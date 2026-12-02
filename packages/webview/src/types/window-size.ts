import { SizeHint } from "../enums";

/**
 * The size of a webview window, in logical pixels.
 */
interface WindowSize {
  /**
   * The width of the window.
   */
  width: number;

  /**
   * The height of the window.
   */
  height: number;

  /**
   * How the width and height are interpreted.
   */
  hint: SizeHint;
}

export { WindowSize };
