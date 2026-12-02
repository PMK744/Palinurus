/**
 * The properties used to create a webview root.
 */
interface RootProperties {
  /**
   * The CSS selector of the element React renders into.
   * Falls back to `document.body` when no element matches.
   */
  selector: string;
}

export { RootProperties };
