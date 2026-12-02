/**
 * The properties of the HTML document a `ReactWebview` renders into.
 */
interface DocumentProperties {
  /**
   * Extra markup added to the document `<head>`, such as `<link>` tags.
   */
  head: string;

  /**
   * A stylesheet added to the document.
   */
  css: string;

  /**
   * The `lang` attribute of the document.
   */
  lang: string;
}

export { DocumentProperties };
