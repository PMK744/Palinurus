import type { ClientScript } from "../types";

/**
 * The property `defineClientScript` stores the module path in.
 */
const ClientModulePath = Symbol.for("palinurus.clientModulePath");

/**
 * A client script that knows the file it was defined in, so it can be
 * bundled with its imports.
 */
type DefinedClientScript<P, E extends Element> = ClientScript<P, E> & {
  readonly [ClientModulePath]: string;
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
 * is bundled for the browser (with Bun.build) when it is first used. When the
 * module is bundled, this function is replaced by one that returns the script.
 *
 * The module is also imported in Bun, like any import. If one of its imports
 * can not load outside a browser, use `clientModule(url)` instead.
 *
 * @param meta The module's `import.meta`.
 * @param script The client script.
 * @returns The script, tagged with the module path.
 */
function defineClientScript<P, E extends Element = HTMLElement>(
  meta: ImportMeta,
  script: ClientScript<P, E>
): DefinedClientScript<P, E> {
  return Object.assign(script, { [ClientModulePath]: meta.path });
}

/**
 * Gets the module path of a script created by `defineClientScript`.
 * @param script The client script.
 * @returns The module path, or null for inline scripts.
 */
function getClientModulePath(script: ClientScript): string | null {
  const path = (script as Partial<DefinedClientScript<unknown, Element>>)[
    ClientModulePath
  ];
  return typeof path === "string" ? path : null;
}

export {
  ClientModulePath,
  DefinedClientScript,
  defineClientScript,
  getClientModulePath
};
