import { PackageSourceDirectory } from "../constants";
import { ScriptKind } from "../enums";

import { ClientModule } from "./client-module";
import { getClientModuleSource } from "./define-client-script";

import type { BunPlugin } from "bun";
import type { ClientScript, PreparedScript } from "../types";
import type { ClientModuleSource } from "./define-client-script";

/**
 * A client script, as passed to `useClientScript`.
 */
type ClientScriptSource<P = any> = ClientScript<P> | ClientModule<P>;

/**
 * Replaces this package with a stub when bundling a client module, so the
 * renderer (React, the reconciler...) is not bundled into the page. The stub
 * only provides `defineClientScript`, which returns the script.
 */
const ClientModuleStub: BunPlugin = {
  name: "palinurus-client-module-stub",
  setup(build) {
    // Match any file of this package, on any path separator
    const escaped = PackageSourceDirectory.replace(
      /[.*+?^${}()|[\]\\]/g,
      "\\$&"
    ).replace(/\\\\|\//g, "[\\\\/]");

    build.onLoad({ filter: new RegExp(`^${escaped}[\\\\/]`) }, () => ({
      contents: "export const defineClientScript = (_meta, script) => script;",
      loader: "js"
    }));
  }
};

/**
 * Prepares client scripts to be sent to the page, and caches them.
 */
class ScriptRegistry {
  /**
   * The prepared inline scripts, keyed by function.
   */
  private static readonly inline = new WeakMap<ClientScript, PreparedScript>();

  /**
   * The bundled modules, keyed by path.
   */
  private static readonly modules = new Map<
    string,
    PreparedScript | Promise<PreparedScript>
  >();

  /**
   * Gets a stable identifier for a script, without preparing it.
   * @param source The client script.
   * @returns The identifier.
   */
  public static identify(source: ClientScriptSource): string {
    const module = this.moduleSource(source);
    return module
      ? `module:${module.path}`
      : this.prepareInline(source as ClientScript).id;
  }

  /**
   * Prepares a client script to be sent to the page.
   * Modules not bundled at build time are bundled on first use, which is
   * asynchronous.
   * @param source The client script.
   * @returns The prepared script.
   */
  public static prepare(
    source: ClientScriptSource
  ): PreparedScript | Promise<PreparedScript> {
    // Check if the script is a module
    const module = this.moduleSource(source);
    if (!module) return this.prepareInline(source as ClientScript);

    let prepared = this.modules.get(module.path);
    if (prepared) return prepared;

    // Use the bundle built ahead of time, if any
    if (module.code !== null) {
      prepared = this.prepareModule(module.path, module.code);
      this.modules.set(module.path, prepared);
      return prepared;
    }

    // Bundle the module once, forgetting failures so they can be retried
    const bundled = this.bundle(module.path).then((code) =>
      this.prepareModule(module.path, code)
    );
    bundled.catch(() => this.modules.delete(module.path));
    this.modules.set(module.path, bundled);
    return bundled;
  }

  /**
   * Bundles a client module for the browser.
   * @param path The absolute path of the module.
   * @returns The bundle, as an ES module.
   */
  public static async bundle(path: string): Promise<string> {
    // Executables have no source files to bundle
    if (this.isCompiled()) {
      throw new Error(
        `The client module ${path} was not bundled at build time. ` +
          "Compile the app with `palinurus build` instead of `bun build --compile`."
      );
    }

    // Bundle the module and its imports into one ES module
    const result = await Bun.build({
      entrypoints: [path],
      target: "browser",
      format: "esm",
      minify: true,
      plugins: [ClientModuleStub]
    });

    // Report the bundler errors
    const output = result.outputs[0];
    if (!result.success || !output) {
      const logs = result.logs.map((log) => String(log)).join("\n");
      throw new Error(`Failed to bundle the client module ${path}:\n${logs}`);
    }

    return output.text();
  }

  /**
   * Gets the module of a script, if it is a module.
   * @param source The client script.
   * @returns The module, or null for inline scripts.
   */
  private static moduleSource(
    source: ClientScriptSource
  ): ClientModuleSource | null {
    if (source instanceof ClientModule) {
      return { path: source.path, code: source.code };
    }
    return getClientModuleSource(source);
  }

  /**
   * Prepares a bundled module.
   * @param path The absolute path of the module.
   * @param code The bundle.
   * @returns The prepared script.
   */
  private static prepareModule(path: string, code: string): PreparedScript {
    return { id: `module:${path}`, kind: ScriptKind.Module, code };
  }

  /**
   * Prepares an inline script from its function source.
   * @param script The client script function.
   * @returns The prepared script.
   */
  private static prepareInline(script: ClientScript): PreparedScript {
    let prepared = this.inline.get(script);
    if (prepared) return prepared;

    // Identify the script by its source, so equal functions share it
    const code = script.toString();
    prepared = {
      id: `inline:${Bun.hash(code).toString(36)}`,
      kind: ScriptKind.Inline,
      code
    };
    this.inline.set(script, prepared);

    return prepared;
  }

  /**
   * Whether the app runs as a compiled executable.
   * @returns True inside `bun build --compile` output.
   */
  private static isCompiled(): boolean {
    return Bun.main.includes("~BUN") || Bun.main.startsWith("/$bunfs/");
  }
}

export { ScriptRegistry, ClientScriptSource };
