import type { ClientScript, PrebundledModule } from "../types";

/**
 * The property `defineClientScript` stores the module information in.
 */
const ClientModuleInfo = Symbol.for("palinurus.clientModule");

/**
 * Where a client module lives, and its bundle when it was built ahead of
 * time by `palinurus build`.
 */
interface ClientModuleSource {
  /**
   * The absolute path of the module.
   */
  path: string;

  /**
   * The browser bundle, or null to bundle the file on first use.
   */
  code: string | null;
}

/**
 * A client script that knows the module it was defined in, so it can be
 * bundled with its imports.
 */
type DefinedClientScript<P, E extends Element> = ClientScript<P, E> & {
  readonly [ClientModuleInfo]: ClientModuleSource;
};

/**
 * Defines the client script of a module, as its default export:
 *
 * ```ts
 * // scene.client.ts
 * import { defineClientScript } from "@palinurus/react";
 * import { createProgram } from "./gl";
 *
 * export default defineClientScript<{ speed: number }, HTMLCanvasElement>(
 *   import.meta,
 *   (canvas, context) => { ... }
 * );
 *
 * // app.tsx
 * import Scene from "./scene.client";
 * useClientScript(canvas, Scene, { speed });
 * ```
 *
 * Unlike inline scripts, the script can use the module's imports: the module
 * is bundled for the browser (with Bun.build) when it is first used. When
 * the app is compiled with `palinurus build`, the module is bundled at build
 * time instead and `import.meta` is replaced with the bundle.
 *
 * The module is also imported in Bun, like any import. If one of its imports
 * can not load outside a browser, use `clientModule(url)` instead.
 *
 * @param meta The module's `import.meta`.
 * @param script The client script.
 * @returns The script, tagged with its module.
 */
function defineClientScript<P, E extends Element = HTMLElement>(
  meta: ImportMeta | PrebundledModule,
  script: ClientScript<P, E>
): DefinedClientScript<P, E> {
  const source: ClientModuleSource = {
    path: meta.path,
    code: "code" in meta ? meta.code : null
  };
  return Object.assign(script, { [ClientModuleInfo]: source });
}

/**
 * Gets the module of a script created by `defineClientScript`.
 * @param script The client script.
 * @returns The module, or null for inline scripts.
 */
function getClientModuleSource(
  script: ClientScript
): ClientModuleSource | null {
  const source = (script as Partial<DefinedClientScript<unknown, Element>>)[
    ClientModuleInfo
  ];
  return source ?? null;
}

export {
  ClientModuleInfo,
  ClientModuleSource,
  DefinedClientScript,
  defineClientScript,
  getClientModuleSource
};
