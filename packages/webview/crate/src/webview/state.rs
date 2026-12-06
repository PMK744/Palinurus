//! Per-window state: the tao window, the (lazily built) wry web view, and
//! everything registered before the web view existed.

use std::{
  cell::{Cell, RefCell},
  collections::VecDeque,
  path::PathBuf,
  rc::Rc,
};

use napi::Result;
use tao::{
  dpi::LogicalSize,
  window::{Fullscreen, Window, WindowId},
};
use wry::{WebContext, WebView, WebViewBuilder};

use crate::{
  bridge::{self, BRIDGE_JS},
  error::{destroyed, to_napi},
  options::{SizeHint, WebviewSettings},
  platform,
};

/// What to show once the web view is built.
pub enum InitialContent {
  Url(String),
  Html(String),
}

/// Queue of raw IPC payloads (`{ id, name, args }` JSON) from the page.
pub type IpcQueue = Rc<RefCell<VecDeque<String>>>;

/// The latest fullscreen change the page asked for, applied by the next
/// `pumpEvents`. The web view reports it from inside its own message
/// handling, where the window must not be changed.
pub type FullscreenRequest = Rc<Cell<Option<bool>>>;

pub struct WebviewState {
  window: Option<Window>,
  webview: Option<WebView>,
  settings: WebviewSettings,
  /// Owns the profile data directory; must outlive the web view on Linux.
  web_context: WebContext,
  initial: Option<InitialContent>,
  init_scripts: Vec<String>,
  bindings: Vec<String>,
  ipc: IpcQueue,
  fullscreen_request: FullscreenRequest,
  temp_html: Option<PathBuf>,
  closed: bool,
  /// Why the web view failed to build, if it did.
  error: Option<String>,
}

impl WebviewState {
  pub fn new(window: Window, settings: WebviewSettings, data_directory: Option<PathBuf>) -> Self {
    Self {
      window: Some(window),
      webview: None,
      settings,
      web_context: WebContext::new(data_directory),
      initial: None,
      init_scripts: Vec::new(),
      bindings: Vec::new(),
      ipc: IpcQueue::default(),
      fullscreen_request: FullscreenRequest::default(),
      temp_html: None,
      closed: false,
      error: None,
    }
  }

  // ---- accessors -----------------------------------------------------------

  pub fn window(&self) -> Result<&Window> {
    self.window.as_ref().ok_or_else(destroyed)
  }

  pub fn window_id(&self) -> Option<WindowId> {
    self.window.as_ref().map(Window::id)
  }

  pub fn webview(&self) -> Option<&WebView> {
    self.webview.as_ref()
  }

  pub fn is_closed(&self) -> bool {
    self.closed
  }

  pub fn error(&self) -> Option<&str> {
    self.error.as_deref()
  }

  pub fn take_messages(&self) -> Vec<String> {
    self.ipc.borrow_mut().drain(..).collect()
  }

  // ---- web view lifecycle --------------------------------------------------

  /// Build the wry web view on first use.
  ///
  /// Deferring this lets `init`/`bind`/`setHTML` calls made right after
  /// construction become real init scripts and initial content, since wry
  /// only accepts init scripts at build time.
  pub fn ensure_webview(&mut self) -> Result<()> {
    if self.webview.is_some() || self.closed {
      return Ok(());
    }

    // The builder borrows the context, so move it out while building
    let mut web_context = std::mem::take(&mut self.web_context);
    let builder = self.configure_builder(&mut web_context);
    let result = platform::build_webview(builder, self.window()?);
    self.web_context = web_context;

    let webview = result?;
    if self.settings.allow_fullscreen {
      platform::watch_page_fullscreen(&webview, self.fullscreen_request.clone())?;
    }
    self.webview = Some(webview);
    Ok(())
  }

  /// Build the web view, closing the window if that fails. The error is kept
  /// for `NativeWebview.error`.
  pub fn ensure_webview_or_close(&mut self) {
    if let Err(error) = self.ensure_webview() {
      self.error = Some(error.reason.clone());
      self.close();
    }
  }

  fn configure_builder<'a>(&mut self, web_context: &'a mut WebContext) -> WebViewBuilder<'a> {
    let ipc = self.ipc.clone();
    let mut builder = WebViewBuilder::new_with_web_context(web_context)
      .with_devtools(self.settings.devtools)
      .with_transparent(self.settings.transparent)
      .with_initialization_script(BRIDGE_JS)
      .with_ipc_handler(move |request| ipc.borrow_mut().push_back(request.into_body()));

    builder = platform::apply_settings(builder, &self.settings);
    if let Some(script) =
      bridge::blocked_shortcuts_script(!self.settings.reload, !self.settings.find)
    {
      builder = builder.with_initialization_script(script);
    }
    if !self.settings.allow_fullscreen {
      builder = builder.with_initialization_script(bridge::DISABLE_FULLSCREEN_JS);
    }

    for script in &self.init_scripts {
      builder = builder.with_initialization_script(script.clone());
    }
    for name in &self.bindings {
      builder = builder.with_initialization_script(bridge::bind_script(name));
    }

    match self.initial.take() {
      Some(InitialContent::Url(url)) => builder.with_url(url),
      Some(InitialContent::Html(html)) => builder.with_html(html),
      None => builder.with_url("about:blank"),
    }
  }

  /// Close the window and release native resources. Idempotent.
  pub fn close(&mut self) {
    self.closed = true;
    // The web view must be dropped before its parent window.
    self.webview = None;
    self.window = None;
    self.ipc.borrow_mut().clear();
    self.remove_temp_html();
  }

  // ---- window --------------------------------------------------------------

  pub fn is_fullscreen(&self) -> bool {
    self
      .window
      .as_ref()
      .is_some_and(|window| window.fullscreen().is_some())
  }

  /// Put the window in (borderless) fullscreen, or restore it. Leaving
  /// fullscreen also leaves the page's fullscreen element, if any.
  pub fn set_fullscreen(&self, enabled: bool) -> Result<()> {
    let window = self.window()?;
    window.set_fullscreen(enabled.then_some(Fullscreen::Borderless(None)));
    if !enabled {
      self.eval_if_built(bridge::EXIT_PAGE_FULLSCREEN_JS)?;
    }
    Ok(())
  }

  /// Apply the fullscreen change the page asked for, if any. Called by
  /// `pumpEvents` outside of tao's event loop.
  pub fn apply_fullscreen_request(&self) {
    let Some(enabled) = self.fullscreen_request.take() else {
      return;
    };
    if let Some(window) = &self.window {
      window.set_fullscreen(enabled.then_some(Fullscreen::Borderless(None)));
    }
  }

  pub fn set_size(&self, width: u32, height: u32, hint: SizeHint) -> Result<()> {
    let window = self.window()?;
    let size = LogicalSize::new(f64::from(width), f64::from(height));
    match hint {
      SizeHint::None => {
        window.set_resizable(true);
        window.set_inner_size(size);
      }
      SizeHint::Min => window.set_min_inner_size(Some(size)),
      SizeHint::Max => window.set_max_inner_size(Some(size)),
      SizeHint::Fixed => {
        window.set_inner_size(size);
        window.set_resizable(false);
      }
    }
    Ok(())
  }

  // ---- content -------------------------------------------------------------

  pub fn navigate(&mut self, url: String) -> Result<()> {
    match &self.webview {
      Some(webview) => webview.load_url(&url).map_err(to_napi),
      None => {
        self.initial = Some(InitialContent::Url(url));
        Ok(())
      }
    }
  }

  pub fn set_html(&mut self, html: String) -> Result<()> {
    if let Some(fallback) = platform::prepare_html(&html)? {
      self.replace_temp_html(fallback.path);
      return self.navigate(fallback.url);
    }
    match &self.webview {
      Some(webview) => webview.load_html(&html).map_err(to_napi),
      None => {
        self.initial = Some(InitialContent::Html(html));
        Ok(())
      }
    }
  }

  fn replace_temp_html(&mut self, path: PathBuf) {
    if self.temp_html.as_ref() != Some(&path) {
      self.remove_temp_html();
    }
    self.temp_html = Some(path);
  }

  fn remove_temp_html(&mut self) {
    if let Some(path) = self.temp_html.take() {
      let _ = std::fs::remove_file(path);
    }
  }

  // ---- scripts -------------------------------------------------------------

  pub fn add_init_script(&mut self, source: String) -> Result<()> {
    // Already built: wry can't add init scripts, so also run it now.
    if let Some(webview) = &self.webview {
      webview.evaluate_script(&source).map_err(to_napi)?;
    }
    self.init_scripts.push(source);
    Ok(())
  }

  pub fn eval(&mut self, source: &str) -> Result<()> {
    self.ensure_webview()?;
    self.eval_if_built(source)
  }

  fn eval_if_built(&self, source: &str) -> Result<()> {
    match &self.webview {
      Some(webview) => webview.evaluate_script(source).map_err(to_napi),
      None => Ok(()),
    }
  }

  // ---- bindings ------------------------------------------------------------

  pub fn bind(&mut self, name: String) -> Result<()> {
    self.eval_if_built(&bridge::bind_script(&name))?;
    if !self.bindings.contains(&name) {
      self.bindings.push(name);
    }
    Ok(())
  }

  pub fn unbind(&mut self, name: &str) -> Result<()> {
    self.bindings.retain(|n| n != name);
    self.eval_if_built(&bridge::unbind_script(name))
  }

  pub fn reply(&self, id: &str, status: i32, result_json: &str) -> Result<()> {
    let script = bridge::reply_script(id, status, result_json).map_err(to_napi)?;
    self.eval_if_built(&script)
  }
}

impl Drop for WebviewState {
  fn drop(&mut self) {
    self.close();
  }
}
