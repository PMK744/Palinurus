//! macOS (WKWebView).

use std::time::Duration;

use napi::Result;
use tao::{platform::macos::WindowExtMacOS, window::Window};
use wry::{WebView, WebViewBuilder};

use super::{HtmlFallback, DISABLE_CONTEXT_MENU_JS};
use crate::{error::to_napi, options::WebviewSettings};

pub fn build_webview(builder: WebViewBuilder<'_>, window: &Window) -> Result<WebView> {
  builder.build(window).map_err(to_napi)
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

pub fn window_handle(window: &Window) -> i64 {
  window.ns_window() as i64
}

pub fn prepare_html(_html: &str) -> Result<Option<HtmlFallback>> {
  Ok(None)
}
