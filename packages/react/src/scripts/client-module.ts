import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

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
   * Only used to carry the props type, never set.
   */
  declare public readonly props?: P;

  /**
   * Creates a new client module.
   * @param path The absolute path of the module file.
   */
  public constructor(path: string) {
    this.path = path;
  }
}

/**
 * Creates a client module from a file.
 * @param specifier A `file:` URL, such as `new URL("./x.ts", import.meta.url)`,
 * or a path, resolved from the current working directory.
 * @returns The client module.
 */
function clientModule<P = any>(specifier: string | URL): ClientModule<P> {
  // Resolve file URLs and relative paths to an absolute path
  const path =
    specifier instanceof URL || specifier.startsWith("file:")
      ? fileURLToPath(specifier)
      : resolve(specifier);

  return new ClientModule<P>(path);
}

export { ClientModule, clientModule };
