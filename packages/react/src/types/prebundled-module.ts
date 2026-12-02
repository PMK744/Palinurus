/**
 * A client module bundled at build time by `palinurus build`, which replaces
 * `import.meta` (or the module URL) with this object in the app's source.
 */
interface PrebundledModule {
  /**
   * The absolute path of the module when it was bundled.
   */
  path: string;

  /**
   * The module bundled for the browser, as an ES module.
   */
  code: string;
}

export { PrebundledModule };
