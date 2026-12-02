import { Webview } from "@palinurus/webview";

import { ClientDocument } from "../client";
import { DefaultDocumentProperties } from "../constants";
import { WebviewRoot } from "../root";

import type { ReactNode } from "react";
import type { DocumentProperties, ReactWebviewProperties } from "../types";

/**
 * A webview that renders React components running in Bun.
 *
 * ```tsx
 * const webview = new ReactWebview({ title: "App" });
 * webview.render(<App />);
 * await webview.run();
 * ```
 */
class ReactWebview extends Webview {
  /**
   * The properties of the HTML document.
   */
  public readonly document: DocumentProperties;

  /**
   * The React root, created on the first render.
   */
  private root: WebviewRoot | null = null;

  /**
   * Creates a new React webview.
   * @param properties The properties of the webview.
   */
  public constructor(properties?: Partial<ReactWebviewProperties>) {
    super(properties);

    // Assign the document properties with the default properties
    this.document = { ...DefaultDocumentProperties, ...properties?.document };

    // Load the document React renders into
    this.setHTML(ClientDocument.create(this.document));
  }

  /**
   * Renders a React element into the webview.
   * @param element The element to render, such as `<App />`.
   */
  public render(element: ReactNode): void {
    this.root ??= new WebviewRoot(this);
    this.root.render(element);
  }

  /**
   * Removes the rendered element from the webview.
   */
  public unmount(): void {
    this.root?.unmount();
  }
}

export { ReactWebview };
