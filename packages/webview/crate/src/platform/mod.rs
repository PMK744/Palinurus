//! OS-specific glue, kept out of the main code paths.

use napi::Result;
use tao::window::Window;
use wry::{WebView, WebViewBuilder};

use crate::{options::WebviewSettings, webview::FullscreenRequest};

#[cfg(any(
  target_os = "linux",
  target_os = "dragonfly",
  target_os = "freebsd",
  target_os = "netbsd",
  target_os = "openbsd"
))]
mod gtk;
#[cfg(any(
  target_os = "linux",
  target_os = "dragonfly",
  target_os = "freebsd",
  target_os = "netbsd",
  target_os = "openbsd"
))]
use gtk as imp;

#[cfg(target_os = "macos")]
mod macos;
#[cfg(target_os = "macos")]
use macos as imp;

#[cfg(target_os = "windows")]
mod windows;
#[cfg(target_os = "windows")]
use windows as imp;

/// Attach a web view to `window`.
pub fn build_webview(builder: WebViewBuilder<'_>, window: &Window) -> Result<WebView> {
  imp::build_webview(builder, window)
}

/// Apply settings that need platform-specific builder calls.
pub fn apply_settings<'a>(
  builder: WebViewBuilder<'a>,
  settings: &WebviewSettings,
) -> WebViewBuilder<'a> {
  imp::apply_settings(builder, settings)
}

/// Fallback for platforms without a native switch: cancel the `contextmenu`
/// event in every page so the browser menu never opens.
#[cfg_attr(target_os = "windows", allow(dead_code))]
const DISABLE_CONTEXT_MENU_JS: &str =
  "window.addEventListener('contextmenu', function (e) { e.preventDefault(); }, true);";

/// Wait up to `wait` for window events before pumping, if the platform needs
/// to do it itself. Returns false when tao should do the waiting.
pub fn wait_for_events(wait: std::time::Duration) -> bool {
  imp::wait_for_events(wait)
}

/// Pump without tao, where the platform does it itself. Returns the native
/// handles of the windows asked to close, or None when tao should pump.
pub fn pump(#[allow(unused_variables)] wait: std::time::Duration) -> Option<Vec<i64>> {
  #[cfg(target_os = "macos")]
  return imp::pump(wait);
  #[cfg(not(target_os = "macos"))]
  None
}

/// Make tao's `run_return` return without `ControlFlow::Exit`, where the
/// platform pumps by itself after the first time. Returns whether it did;
/// tao's control flow should then be `ControlFlow::Wait`.
///
/// On macOS tao remembers `Exit` after `run_return`, and then stops every
/// wait of [`pump`] before it begins. `Wait` also turns off tao's polling
/// timer, which would otherwise wake the run loop all the time.
pub fn leave_tao_waiting() -> bool {
  #[cfg(target_os = "macos")]
  return imp::leave_tao_waiting();
  #[cfg(not(target_os = "macos"))]
  false
}

/// Report the page entering or leaving fullscreen (`requestFullscreen()`,
/// a video's fullscreen button) into `request`, so the window follows it.
pub fn watch_page_fullscreen(webview: &WebView, request: FullscreenRequest) -> Result<()> {
  imp::watch_page_fullscreen(webview, request)
}

/// Raw native window pointer: `HWND`, `NSWindow*` or `GtkWindow*`.
pub fn window_handle(window: &Window) -> i64 {
  imp::window_handle(window)
}

/// Rewrite HTML that the platform can't load directly. Returns a URL to load
/// instead, if needed.
pub fn prepare_html(html: &str) -> Result<Option<HtmlFallback>> {
  imp::prepare_html(html)
}

/// HTML written to a temporary file because it couldn't be loaded inline.
pub struct HtmlFallback {
  pub url: String,
  pub path: std::path::PathBuf,
}
