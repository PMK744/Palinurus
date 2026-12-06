import { SizeHint } from "../enums";
import { WebviewProperties } from "../types";

/**
 * The default properties used when creating a webview.
 */
const DefaultWebviewProperties: WebviewProperties = {
  devtools: true,
  contextMenu: true,
  reload: true,
  find: true,
  fullscreen: false,
  allowFullscreen: true,
  icon: null,
  title: "",
  size: { width: 1024, height: 768, hint: SizeHint.None },
  transparent: false,
  decorations: true,
  dataDirectory: null
};

export { DefaultWebviewProperties };
