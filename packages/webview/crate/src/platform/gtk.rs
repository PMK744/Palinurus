//! Linux and BSDs (WebKitGTK).

use std::time::Duration;

use napi::{Error, Result};
use tao::{platform::unix::WindowExtUnix, window::Window};
use wry::{WebView, WebViewBuilder, WebViewBuilderExtUnix};

use super::{HtmlFallback, DISABLE_CONTEXT_MENU_JS};
use crate::{error::to_napi, options::WebviewSettings, webview::FullscreenRequest};

pub fn build_webview(builder: WebViewBuilder<'_>, window: &Window) -> Result<WebView> {
  let vbox = window
    .default_vbox()
    .ok_or_else(|| Error::from_reason("window has no default vbox"))?;
  builder.build_gtk(vbox).map_err(to_napi)
}

pub fn apply_settings<'a>(
  builder: WebViewBuilder<'a>,
  settings: &WebviewSettings,
) -> WebViewBuilder<'a> {
  if settings.context_menu {
    builder
  } else {
    builder.with_initialization_script(DISABLE_CONTEXT_MENU_JS)
  }
}

/// tao's own wait is used on this platform.
pub fn wait_for_events(_wait: Duration) -> bool {
  false
}

/// Not handled yet: WebKitGTK fullscreens the window itself; WKWebView's
/// element fullscreen is not wired up.
pub fn watch_page_fullscreen(_webview: &WebView, _request: FullscreenRequest) -> Result<()> {
  Ok(())
}

pub fn window_handle(window: &Window) -> i64 {
  window.gtk_window() as *const _ as i64
}

pub fn prepare_html(_html: &str) -> Result<Option<HtmlFallback>> {
  Ok(None)
}
