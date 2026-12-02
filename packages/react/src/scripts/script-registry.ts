import { dirname } from "node:path";
import { fileURLToPath } from "node:url";

import { ScriptKind } from "../enums";

import { ClientModule } from "./client-module";
import { getClientModulePath } from "./define-client-script";

import type { BunPlugin } from "bun";
import type { ClientScript, PreparedScript } from "../types";

/**
 * A client script, as passed to `useClientScript`.
 */
type ClientScriptSource<P = any> = ClientScript<P> | ClientModule<P>;

/**
 * The source directory of this package. Client modules import
 * `defineClientScript` from it, so bundles replace it with a stub.
 */
const PackageSourceDirectory = dirname(dirname(fileURLToPath(import.meta.url)));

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
  private static readonly modules = new Map<string, Promise<PreparedScript>>();

  /**
   * Gets a stable identifier for a script, without preparing it.
   * @param source The client script.
   * @returns The identifier.
   */
  public static identify(source: ClientScriptSource): string {
    const path = this.modulePath(source);
    return path !== null
      ? `module:${path}`
      : this.prepareInline(source as ClientScript).id;
  }

  /**
   * Prepares a client script to be sent to the page.
   * Modules are bundled on first use, which is asynchronous.
   * @param source The client script.
   * @returns The prepared script.
   */
  public static prepare(
    source: ClientScriptSource
  ): PreparedScript | Promise<PreparedScript> {
    // Check if the script is a module
    const path = this.modulePath(source);
    if (path === null) return this.prepareInline(source as ClientScript);

    let prepared = this.modules.get(path);
    if (!prepared) {
      // Bundle the module once, forgetting failures so they can be retried
      prepared = this.bundle(path);
      prepared.catch(() => this.modules.delete(path));
      this.modules.set(path, prepared);
    }
    return prepared;
  }

  /**
   * Gets the module path of a script, if it is a module.
   * @param source The client script.
   * @returns The module path, or null for inline scripts.
   */
  private static modulePath(source: ClientScriptSource): string | null {
    if (source instanceof ClientModule) return source.path;
    return getClientModulePath(source);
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
   * Bundles a client module for the browser.
   * @param path The absolute path of the module.
   * @returns The prepared script.
   */
  private static async bundle(path: string): Promise<PreparedScript> {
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

    return {
      id: `module:${path}`,
      kind: ScriptKind.Module,
      code: await output.text()
    };
  }
}

export { ScriptRegistry, ClientScriptSource };
