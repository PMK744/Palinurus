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
   * Whether the page can be reloaded with F5, Ctrl+R or Cmd+R (with or
   * without Shift). The "Reload" item of the context menu is not affected;
   * hide the menu with `contextMenu: false`.
   */
  reload: boolean;

  /**
   * The window icon, as the bytes of a PNG, ICO, JPEG or BMP image, such as
   * `await Bun.file("icon.png").bytes()`. On Windows it is also the taskbar
   * icon. macOS has no window icons, the Dock shows the application's icon.
   */
  icon: Uint8Array | null;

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
   * localStorage and cache. When null, each app gets its own folder in the
   * platform's application data directory, keyed by its entry script (see
   * `AppDataDirectory`).
   */
  dataDirectory: string | null;
}

export { WebviewProperties };
