//! Types shared with JS: constructor options and size hints.

use napi::bindgen_prelude::Uint8Array;
use napi_derive::napi;

pub const DEFAULT_WIDTH: u32 = 1024;
pub const DEFAULT_HEIGHT: u32 = 768;

/// How `width`/`height` passed to `setSize` are interpreted.
#[napi]
pub enum SizeHint {
  /// Width and height are the default size.
  None = 0,
  /// Width and height are minimum bounds.
  Min = 1,
  /// Width and height are maximum bounds.
  Max = 2,
  /// Window size cannot be changed by the user.
  Fixed = 3,
}

/// Options for `new NativeWebview(options)`.
#[napi(object)]
#[derive(Default)]
pub struct WebviewOptions {
  /// Allow opening developer tools (F12, Ctrl+Shift+I, "Inspect").
  /// Default true.
  pub devtools: Option<bool>,
  /// Show the browser's right-click context menu. Default true.
  pub context_menu: Option<bool>,
  /// Allow reloading the page with F5, Ctrl+R or Cmd+R. Default true.
  pub reload: Option<bool>,
  /// Allow the find bar (F3, Ctrl+F, Cmd+F, Ctrl+G). Default true.
  pub find: Option<bool>,
  /// Start the window in fullscreen. Default false.
  pub fullscreen: Option<bool>,
  /// Let the page's Fullscreen API (`element.requestFullscreen()`) put the
  /// window in fullscreen. When false, the page can not enter fullscreen.
  /// Default true.
  pub allow_fullscreen: Option<bool>,
  /// Window icon, as PNG, ICO, JPEG or BMP bytes.
  pub icon: Option<Uint8Array>,
  /// Initial window title.
  pub title: Option<String>,
  /// Initial width in logical pixels (default 1024).
  pub width: Option<u32>,
  /// Initial height in logical pixels (default 768).
  pub height: Option<u32>,
  /// Size hint for the initial size (default `SizeHint.None`).
  pub hint: Option<SizeHint>,
  /// Make the window transparent.
  pub transparent: Option<bool>,
  /// Show window decorations (default true).
  pub decorations: Option<bool>,
  /// Directory for the web view's profile data (cookies, localStorage,
  /// cache). Without one, the platform default is used, which on Windows is
  /// shared by every app run with the same executable; the TypeScript API
  /// always passes a per-app directory.
  pub data_directory: Option<String>,
}

/// Web view settings resolved from [`WebviewOptions`], applied when the web
/// view is built.
#[derive(Clone, Copy)]
pub struct WebviewSettings {
  pub devtools: bool,
  pub context_menu: bool,
  pub reload: bool,
  pub find: bool,
  pub allow_fullscreen: bool,
  pub transparent: bool,
}

impl From<&WebviewOptions> for WebviewSettings {
  fn from(options: &WebviewOptions) -> Self {
    Self {
      devtools: options.devtools.unwrap_or(true),
      context_menu: options.context_menu.unwrap_or(true),
      reload: options.reload.unwrap_or(true),
      find: options.find.unwrap_or(true),
      allow_fullscreen: options.allow_fullscreen.unwrap_or(true),
      transparent: options.transparent.unwrap_or(false),
    }
  }
}
