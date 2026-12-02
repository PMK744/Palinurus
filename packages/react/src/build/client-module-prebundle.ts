import { extname, resolve, sep } from "node:path";

import { PackageSourceDirectory } from "../constants";
import { ScriptRegistry } from "../scripts";

import { ClientModuleTransform } from "./client-module-transform";

import type { BunPlugin, Loader } from "bun";

/**
 * The loader of each source file extension.
 */
const Loaders: Record<string, Loader> = {
  ".ts": "ts",
  ".mts": "ts",
  ".cts": "ts",
  ".tsx": "tsx",
  ".js": "js",
  ".mjs": "js",
  ".cjs": "js",
  ".jsx": "jsx"
};

/**
 * Matches the source files the plugins look at.
 */
const SourceFilter = /\.[cm]?[jt]sx?$/;

/**
 * Bundles an app's client modules at build time, so they work in compiled
 * executables. See `ClientModuleTransform` for what is rewritten.
 *
 * Bundling can not run inside a bundler plugin (it deadlocks), so this works
 * in three steps: `collect` finds the client modules with a first bundle,
 * `bundle` builds them for the browser, and `rewrite` returns the plugin that
 * swaps them in during the real build.
 */
class ClientModulePrebundle {
  /**
   * Finds the client modules an app uses.
   * @param entry The entry file of the app.
   * @returns The absolute paths of the client modules.
   */
  public static async collect(entry: string): Promise<Set<string>> {
    const paths = new Set<string>();

    // Bundle the app once, only to visit its files
    const result = await Bun.build({
      entrypoints: [entry],
      target: "bun",
      plugins: [
        {
          name: "palinurus-client-module-collect",
          setup: (build) => {
            build.onLoad({ filter: SourceFilter }, async (args) => {
              const source = await this.read(args.path);
              if (source === null) return undefined;

              const file = resolve(args.path);
              for (const rewrite of ClientModuleTransform.find(source, file)) {
                paths.add(rewrite.path);
              }
              return undefined;
            });
          }
        }
      ]
    });

    if (!result.success) {
      const logs = result.logs.map((log) => String(log)).join("\n");
      throw new Error(`Failed to bundle ${entry}:\n${logs}`);
    }

    return paths;
  }

  /**
   * Bundles client modules for the browser, one after another.
   * @param paths The absolute paths of the client modules.
   * @returns The bundles, by path.
   */
  public static async bundle(
    paths: Iterable<string>
  ): Promise<Map<string, string>> {
    const bundles = new Map<string, string>();
    for (const path of paths) {
      bundles.set(path, await ScriptRegistry.bundle(path));
    }
    return bundles;
  }

  /**
   * Creates the plugin that swaps the bundles into the app's source.
   * @param bundles The bundles, by path.
   * @returns The plugin.
   */
  public static rewrite(bundles: ReadonlyMap<string, string>): BunPlugin {
    return {
      name: "palinurus-client-module-rewrite",
      setup: (build) => {
        build.onLoad({ filter: SourceFilter }, async (args) => {
          const source = await this.read(args.path);
          if (source === null) return undefined;

          const transformed = ClientModuleTransform.transform(
            source,
            resolve(args.path),
            bundles
          );
          if (transformed === null) return undefined;

          return {
            contents: transformed,
            loader: Loaders[extname(args.path)] ?? "ts"
          };
        });
      }
    };
  }

  /**
   * Reads a source file that may reference client modules.
   * @param path The path of the file.
   * @returns The source, or null if the file can not reference any.
   */
  private static async read(path: string): Promise<string | null> {
    // This package only mentions these calls in comments
    const ownSource = resolve(PackageSourceDirectory) + sep;
    if (resolve(path).startsWith(ownSource)) return null;

    const source = await Bun.file(path).text();
    const mentions =
      source.includes("defineClientScript") || source.includes("clientModule");
    return mentions ? source : null;
  }
}

export { ClientModulePrebundle };
