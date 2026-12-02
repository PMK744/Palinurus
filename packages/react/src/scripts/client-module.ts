import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

import type { PrebundledModule } from "../types";

/**
 * A client script stored in its own file, bundled for the browser, without
 * importing the file in Bun.
 *
 * Prefer `defineClientScript` in the module and a plain `import`. Use this
 * when the module imports code that can not load outside a browser.
 *
 * ```ts
 * const Scene = clientModule<{ speed: number }>(
 *   new URL("./scene.client.ts", import.meta.url)
 * );
 * ```
 */
class ClientModule<P = any> {
  /**
   * The absolute path of the module file.
   */
  public readonly path: string;

  /**
   * The browser bundle when built ahead of time by `palinurus build`, or
   * null to bundle the file on first use.
   */
  public readonly code: string | null;

  /**
   * Only used to carry the props type, never set.
   */
  declare public readonly props?: P;

  /**
   * Creates a new client module.
   * @param path The absolute path of the module file.
   * @param code The browser bundle, if already built.
   */
  public constructor(path: string, code: string | null = null) {
    this.path = path;
    this.code = code;
  }
}

/**
 * Creates a client module from a file.
 * @param specifier A `file:` URL, such as `new URL("./x.ts", import.meta.url)`,
 * or a path, resolved from the current working directory. `palinurus build`
 * replaces `new URL("./x.ts", import.meta.url)` with the module's bundle.
 * @returns The client module.
 */
function clientModule<P = any>(
  specifier: string | URL | PrebundledModule
): ClientModule<P> {
  // Check if the module was bundled at build time
  if (typeof specifier === "object" && !(specifier instanceof URL)) {
    return new ClientModule<P>(specifier.path, specifier.code);
  }

  // Resolve file URLs and relative paths to an absolute path
  const path =
    specifier instanceof URL || specifier.startsWith("file:")
      ? fileURLToPath(specifier)
      : resolve(specifier);

  return new ClientModule<P>(path);
}

export { ClientModule, clientModule };
