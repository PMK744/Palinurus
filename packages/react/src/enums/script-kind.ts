/**
 * How a client script is delivered to the page.
 */
enum ScriptKind {
  /**
   * A self-contained function, sent as source and evaluated.
   */
  Inline,

  /**
   * A module bundled for the browser, imported with its dependencies.
   */
  Module
}

export { ScriptKind };
