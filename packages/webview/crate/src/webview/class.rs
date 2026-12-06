//! `NativeWebview`: the class exported to JS. A thin layer that forwards to
//! [`WebviewState`]; keep logic out of here.

use std::{cell::RefCell, rc::Rc};

use napi::{
  bindgen_prelude::{BigInt, Uint8Array},
  Result,
};
use napi_derive::napi;
use tao::{
  dpi::LogicalSize,
  window::{Fullscreen, WindowBuilder},
};

use super::{registry, WebviewState};
use crate::{
  error::to_napi,
  event_loop::with_event_loop,
  icon,
  options::{SizeHint, WebviewOptions, WebviewSettings, DEFAULT_HEIGHT, DEFAULT_WIDTH},
  platform,
};

/// A native window hosting a web view.
#[napi]
pub struct NativeWebview {
  state: Rc<RefCell<WebviewState>>,
}

#[napi]
impl NativeWebview {
  #[napi(constructor)]
  pub fn new(options: Option<WebviewOptions>) -> Result<Self> {
    let options = options.unwrap_or_default();
    let width = options.width.unwrap_or(DEFAULT_WIDTH);
    let height = options.height.unwrap_or(DEFAULT_HEIGHT);
    let settings = WebviewSettings::from(&options);
    // Decode the icon first, so a bad image fails before a window opens
    let window_icon = options.icon.as_deref().map(icon::decode).transpose()?;

    let window = with_event_loop(|event_loop| {
      WindowBuilder::new()
        .with_title(options.title.as_deref().unwrap_or(""))
        .with_inner_size(LogicalSize::new(f64::from(width), f64::from(height)))
        .with_transparent(settings.transparent)
        .with_decorations(options.decorations.unwrap_or(true))
        .with_fullscreen(
          options
            .fullscreen
            .unwrap_or(false)
            .then_some(Fullscreen::Borderless(None)),
        )
        .build(event_loop)
    })
    .map_err(to_napi)?;

    if let Some(window_icon) = window_icon {
      icon::apply(&window, window_icon);
    }

    let data_directory = options.data_directory.map(std::path::PathBuf::from);
    let state = WebviewState::new(window, settings, data_directory);
    if let Some(hint) = options.hint {
      state.set_size(width, height, hint)?;
    }

    let state = Rc::new(RefCell::new(state));
    registry::register(&state);
    Ok(Self { state })
  }

  /// Whether the window has been closed or destroyed.
  #[napi(getter)]
  pub fn closed(&self) -> bool {
    self.state.borrow().is_closed()
  }

  /// Why the web view failed to build, if it did. The window is closed.
  #[napi(getter)]
  pub fn error(&self) -> Option<String> {
    self.state.borrow().error().map(str::to_owned)
  }

  /// Native window handle (`HWND` on Windows, `NSWindow*` on macOS,
  /// `GtkWindow*` on Linux), or 0 if destroyed.
  #[napi(getter)]
  pub fn window_handle(&self) -> BigInt {
    let state = self.state.borrow();
    let handle = state.window().map(platform::window_handle).unwrap_or(0);
    BigInt::from(handle)
  }

  #[napi]
  pub fn set_title(&self, title: String) -> Result<()> {
    self.state.borrow().window()?.set_title(&title);
    Ok(())
  }

  #[napi]
  pub fn set_size(&self, width: u32, height: u32, hint: Option<SizeHint>) -> Result<()> {
    let hint = hint.unwrap_or(SizeHint::None);
    self.state.borrow().set_size(width, height, hint)
  }

  /// Set the window icon from PNG, ICO, JPEG or BMP bytes.
  #[napi]
  pub fn set_icon(&self, image: Uint8Array) -> Result<()> {
    let window_icon = icon::decode(&image)?;
    icon::apply(self.state.borrow().window()?, window_icon);
    Ok(())
  }

  /// Whether the window is in fullscreen.
  #[napi(getter)]
  pub fn is_fullscreen(&self) -> bool {
    self.state.borrow().is_fullscreen()
  }

  /// Put the window in borderless fullscreen, or restore it.
  #[napi]
  pub fn set_fullscreen(&self, enabled: bool) -> Result<()> {
    self.state.borrow().set_fullscreen(enabled)
  }

  #[napi]
  pub fn set_visible(&self, visible: bool) -> Result<()> {
    self.state.borrow().window()?.set_visible(visible);
    Ok(())
  }

  /// Navigate to a URL (`https:`, `file:`, `data:` …).
  #[napi]
  pub fn navigate(&self, url: String) -> Result<()> {
    self.state.borrow_mut().navigate(url)
  }

  /// Replace the page with an HTML document.
  #[napi(js_name = "setHTML")]
  pub fn set_html(&self, html: String) -> Result<()> {
    self.state.borrow_mut().set_html(html)
  }

  /// Inject JavaScript that runs on every page load before `window.onload`.
  ///
  /// Scripts registered before the first navigation are true init scripts.
  /// Scripts added later are also evaluated on the current page immediately.
  #[napi]
  pub fn init(&self, source: String) -> Result<()> {
    self.state.borrow_mut().add_init_script(source)
  }

  /// Evaluate JavaScript in the current page. The result is ignored.
  #[napi]
  pub fn eval(&self, source: String) -> Result<()> {
    self.state.borrow_mut().eval(&source)
  }

  /// Expose `window[name]` in the page as an async function. Calls arrive in
  /// `takeMessages()` as JSON `{ id, name, args }`.
  #[napi]
  pub fn bind(&self, name: String) -> Result<()> {
    self.state.borrow_mut().bind(name)
  }

  #[napi]
  pub fn unbind(&self, name: String) -> Result<()> {
    self.state.borrow_mut().unbind(&name)
  }

  /// Settle a pending bound call. `status` 0 resolves, anything else rejects.
  /// `result` must be a JSON string, or empty for `undefined`.
  #[napi(js_name = "return")]
  pub fn return_value(&self, id: String, status: i32, result: String) -> Result<()> {
    self.state.borrow().reply(&id, status, &result)
  }

  /// Drain IPC payloads received from the page since the last call.
  #[napi]
  pub fn take_messages(&self) -> Vec<String> {
    self.state.borrow().take_messages()
  }

  #[napi]
  pub fn open_devtools(&self) {
    if let Some(webview) = self.state.borrow().webview() {
      webview.open_devtools();
    }
  }

  /// Close the window and free native resources.
  #[napi]
  pub fn destroy(&self) {
    self.state.borrow_mut().close();
  }
}
