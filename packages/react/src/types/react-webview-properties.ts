import type { WebviewProperties } from "@palinurus/webview";

import { DocumentProperties } from "./document-properties";

/**
 * The properties used to create a `ReactWebview`.
 */
interface ReactWebviewProperties extends WebviewProperties {
  /**
   * The HTML document React renders into.
   */
  document: Partial<DocumentProperties>;
}

export { ReactWebviewProperties };
