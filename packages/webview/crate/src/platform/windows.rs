//! Windows (WebView2).

use std::{
  hash::{DefaultHasher, Hash, Hasher},
  time::Duration,
};

use napi::Result;
use tao::{platform::windows::WindowExtWindows, window::Window};
use wry::{WebView, WebViewBuilder, WebViewBuilderExtWindows};

use super::HtmlFallback;
use crate::{error::to_napi, options::WebviewSettings, webview::FullscreenRequest};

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

/// Block until a window message arrives or `wait` passes.
///
/// tao's own `ControlFlow::WaitUntil` uses a timer thread that can post a
/// wake-up message after `pump_events` has returned. When a nested message
/// loop (WebView2 creation) later dispatches it, tao calls its event handler
/// outside of `run_return` and panics. Waiting here instead means tao never
/// starts that timer.
pub fn wait_for_events(wait: Duration) -> bool {
  use windows::Win32::UI::WindowsAndMessaging::{
    MsgWaitForMultipleObjectsEx, MWMO_INPUTAVAILABLE, QS_ALLINPUT,
  };

  if !wait.is_zero() {
    let millis = u32::try_from(wait.as_millis()).unwrap_or(u32::MAX);
    // SAFETY: no handles are passed; this only waits on the thread's queue.
    unsafe {
      MsgWaitForMultipleObjectsEx(None, millis, QS_ALLINPUT, MWMO_INPUTAVAILABLE);
    }
  }
  true
}

/// WebView2 only fills its own bounds when the page enters fullscreen; the
/// host has to resize the window. Record each change for `pumpEvents`.
pub fn watch_page_fullscreen(webview: &WebView, request: FullscreenRequest) -> Result<()> {
  use webview2_com::ContainsFullScreenElementChangedEventHandler;
  use wry::WebViewExtWindows;

  let core = webview.webview();
  let handler =
    ContainsFullScreenElementChangedEventHandler::create(Box::new(move |sender, _args| {
      if let Some(sender) = sender {
        let mut contains = windows_core::BOOL::default();
        // SAFETY: `sender` is the live web view raising this event.
        unsafe { sender.ContainsFullScreenElement(&mut contains)? };
        request.set(Some(contains.as_bool()));
      }
      Ok(())
    }));

  let mut token = 0i64;
  // SAFETY: the handler lives as long as the web view, which owns it.
  unsafe { core.add_ContainsFullScreenElementChanged(&handler, &mut token) }.map_err(to_napi)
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
