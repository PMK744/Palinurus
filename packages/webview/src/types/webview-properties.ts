import { WindowSize } from "./window-size";

/**
 * The properties used to create a webview.
 */
interface WebviewProperties {
  /**
   * Whether the developer tools can be opened, using F12, Ctrl+Shift+I or the
   * "Inspect" context menu item.
   */
  devtools: boolean;

  /**
   * Whether the browser's right-click context menu is shown.
   * Pages can still handle the `contextmenu` event themselves.
   */
  contextMenu: boolean;

  /**
   * The initial title of the window.
   */
  title: string;

  /**
   * The initial size of the window.
   */
  size: WindowSize;

  /**
   * Whether the window background is transparent.
   */
  transparent: boolean;

  /**
   * Whether the operating system title bar and borders are shown.
   */
  decorations: boolean;

  /**
   * The directory where the web view keeps its profile data, such as cookies,
   * localStorage and cache. When null, the platform default is used, which on
   * Windows is shared by every app started with the same executable.
   */
  dataDirectory: string | null;
}

export { WebviewProperties };
