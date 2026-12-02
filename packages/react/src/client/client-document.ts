import { DefaultRootProperties } from "../constants";

import type { DocumentProperties } from "../types";

/**
 * Builds the HTML document a `ReactWebview` renders into.
 */
class ClientDocument {
  /**
   * Builds the HTML document.
   * @param properties The properties of the document.
   * @returns The HTML source.
   */
  public static create(properties: DocumentProperties): string {
    // The root element matches the default root selector
    const rootId = DefaultRootProperties.selector.slice(1);

    return [
      "<!doctype html>",
      `<html lang="${properties.lang}">`,
      "<head>",
      '<meta charset="utf-8">',
      '<meta name="viewport" content="width=device-width, initial-scale=1">',
      properties.head,
      properties.css ? `<style>${properties.css}</style>` : "",
      "</head>",
      "<body>",
      `<div id="${rootId}"></div>`,
      "</body>",
      "</html>"
    ].join("\n");
  }
}

export { ClientDocument };
