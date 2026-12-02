//! Windows (WebView2).

use std::hash::{DefaultHasher, Hash, Hasher};

use napi::Result;
use tao::{platform::windows::WindowExtWindows, window::Window};
use wry::{WebView, WebViewBuilder, WebViewBuilderExtWindows};

use super::HtmlFallback;
use crate::{error::to_napi, options::WebviewSettings};

/// WebView2's `NavigateToString` rejects strings larger than 2 MiB.
const NAVIGATE_TO_STRING_LIMIT_BYTES: usize = 2 * 1024 * 1024;

pub fn build_webview(builder: WebViewBuilder<'_>, window: &Window) -> Result<WebView> {
  builder.build(window).map_err(to_napi)
}

/// WebView2 has a native switch for the default context menus.
pub fn apply_settings<'a>(
  builder: WebViewBuilder<'a>,
  settings: &WebviewSettings,
) -> WebViewBuilder<'a> {
  builder.with_default_context_menus(settings.context_menu)
}

pub fn window_handle(window: &Window) -> i64 {
  window.hwnd() as i64
}

/// Large documents are written to a temp file and loaded by `file://` URL.
pub fn prepare_html(html: &str) -> Result<Option<HtmlFallback>> {
  if html.len() <= NAVIGATE_TO_STRING_LIMIT_BYTES {
    return Ok(None);
  }
  let mut hasher = DefaultHasher::new();
  html.hash(&mut hasher);
  let path = std::env::temp_dir().join(format!("palinurus-{:016x}.html", hasher.finish()));
  std::fs::write(&path, html).map_err(to_napi)?;
  let url = format!("file:///{}", path.display().to_string().replace('\\', "/"));
  Ok(Some(HtmlFallback { url, path }))
}
