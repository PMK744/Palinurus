//! macOS (WKWebView).

use std::{
  cell::{Cell, RefCell},
  ffi::c_void,
  time::Duration,
};

use napi::Result;
use objc2::{
  class, msg_send,
  runtime::{AnyClass, AnyObject, Bool, Imp, Sel},
  sel,
};
use tao::{platform::macos::WindowExtMacOS, window::Window};
use wry::{WebView, WebViewBuilder};

use super::{HtmlFallback, DISABLE_CONTEXT_MENU_JS};
use crate::{error::to_napi, options::WebviewSettings, webview::FullscreenRequest};

pub fn build_webview(builder: WebViewBuilder<'_>, window: &Window) -> Result<WebView> {
  let webview = builder.build(window).map_err(to_napi)?;
  allow_pointer_lock(&webview);
  Ok(webview)
}

/// WKWebView refuses `requestPointerLock()` unless its UI delegate answers
/// WebKit's private `_webViewRequestPointerLock:`, which wry's delegate
/// doesn't. Having the method is enough: WebKit then grants the lock.
fn allow_pointer_lock(webview: &WebView) {
  use objc2::ffi::class_addMethod;
  use wry::WebViewExtMacOS;

  extern "C-unwind" fn grant(_this: &AnyObject, _cmd: Sel, _webview: *mut AnyObject) {}

  let view = webview.webview();
  // SAFETY: the delegate is an Objective-C object; the method matches
  // WebKit's `- (void)_webViewRequestPointerLock:(WKWebView *)webView`.
  unsafe {
    let delegate: *mut AnyObject = msg_send![&*view, UIDelegate];
    let Some(delegate_ref) = delegate.as_ref() else {
      return;
    };
    let class = delegate_ref.class() as *const AnyClass as *mut AnyClass;
    let imp =
      std::mem::transmute::<extern "C-unwind" fn(&AnyObject, Sel, *mut AnyObject), Imp>(grant);
    // Already there for every web view after the first, which is fine
    class_addMethod(
      class,
      sel!(_webViewRequestPointerLock:),
      imp,
      c"v@:@".as_ptr(),
    );
    // WebKit reads which methods the delegate has when it's set
    let _: () = msg_send![&*view, setUIDelegate: delegate];
  }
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

/// Stops `[NSApp run]` the way tao does for `ControlFlow::Exit`, so that
/// tao's `run_return` returns while its control flow is something else.
pub fn leave_tao_waiting() -> bool {
  #[repr(C)]
  struct Point {
    x: f64,
    y: f64,
  }
  // SAFETY: laid out as CGPoint.
  unsafe impl objc2::Encode for Point {
    const ENCODING: objc2::Encoding =
      objc2::Encoding::Struct("CGPoint", &[f64::ENCODING, f64::ENCODING]);
  }
  const APPLICATION_DEFINED: usize = 15; // NSEventTypeApplicationDefined

  // SAFETY: called from tao's handler, on the main thread inside `[NSApp run]`.
  unsafe {
    let app: *mut AnyObject = msg_send![class!(NSApplication), sharedApplication];
    let _: () = msg_send![app, stop: std::ptr::null_mut::<AnyObject>()];
    // `stop:` takes effect once an event has been handled: post one
    let event: *mut AnyObject = msg_send![
      class!(NSEvent),
      otherEventWithType: APPLICATION_DEFINED,
      location: Point { x: 0.0, y: 0.0 },
      modifierFlags: 0usize,
      timestamp: 0.0f64,
      windowNumber: 0isize,
      context: std::ptr::null_mut::<AnyObject>(),
      subtype: 0i16,
      data1: 0isize,
      data2: 0isize
    ];
    let _: () = msg_send![app, postEvent: event, atStart: Bool::YES];
  }
  true
}

/// tao's own wait is used for the first pump, which launches the app.
pub fn wait_for_events(_wait: Duration) -> bool {
  false
}

thread_local! {
  /// Whether tao's loop has run once, launching the app.
  static LAUNCHED: Cell<bool> = const { Cell::new(false) };
  /// The windows whose close button was pressed since the last pump.
  static CLOSING: RefCell<Vec<i64>> = const { RefCell::new(Vec::new()) };
}

/// Pumps without tao once the app has launched.
///
/// tao's `run_return` goes through `[NSApp run]` on every call, and that
/// doesn't let go until the next display frame: each pump blocked JS for
/// ~16.7ms (one frame at 60Hz) while spinning a core. Draining AppKit's
/// events directly returns as soon as the queue is empty.
///
/// tao's event handler only exists inside `run_return`, so window events
/// queued outside it are dropped; the one the pump needs, the close button,
/// is caught here instead (see [`catch_close_button`]).
///
/// Returns None for the first pump, which tao runs to launch the app, and
/// the native handles of windows asked to close for every one after.
pub fn pump(wait: Duration) -> Option<Vec<i64>> {
  if !LAUNCHED.replace(true) {
    return None;
  }
  catch_close_button();
  objc2::rc::autoreleasepool(|_| {
    // SAFETY: pumping happens on the main thread, where the app lives.
    unsafe {
      if !drain_events() && !wait.is_zero() {
        // Sleep until input, a WebKit message or another source arrives
        CFRunLoopRunInMode(kCFRunLoopDefaultMode, wait.as_secs_f64(), 1);
        drain_events();
      }
    }
  });
  Some(CLOSING.take())
}

#[link(name = "CoreFoundation", kind = "framework")]
extern "C" {
  static kCFRunLoopDefaultMode: *const c_void;
  fn CFRunLoopRunInMode(mode: *const c_void, seconds: f64, return_after_source_handled: u8) -> i32;
}

/// Hands every queued AppKit event to the app, without waiting. Returns
/// whether there were any.
unsafe fn drain_events() -> bool {
  #[link(name = "Foundation", kind = "framework")]
  extern "C" {
    static NSDefaultRunLoopMode: *mut AnyObject;
  }
  let app: *mut AnyObject = msg_send![class!(NSApplication), sharedApplication];
  let past: *mut AnyObject = msg_send![class!(NSDate), distantPast];
  let mut any = false;
  loop {
    let event: *mut AnyObject = msg_send![
      app,
      nextEventMatchingMask: u64::MAX,
      untilDate: past,
      inMode: NSDefaultRunLoopMode,
      dequeue: true
    ];
    if event.is_null() {
      return any;
    }
    any = true;
    let _: () = msg_send![app, sendEvent: event];
  }
}

/// Points tao's `windowShouldClose:` at one that records the window for the
/// pump. tao's own only queues a `CloseRequested` event, which nothing
/// would receive outside `run_return`. Either way the window stays open
/// until it's destroyed.
fn catch_close_button() {
  extern "C-unwind" fn should_close(_this: &AnyObject, _cmd: Sel, window: *mut AnyObject) -> Bool {
    CLOSING.with_borrow_mut(|closing| closing.push(window as i64));
    Bool::NO
  }

  thread_local! {
    static CAUGHT: Cell<bool> = const { Cell::new(false) };
  }
  if CAUGHT.get() {
    return;
  }
  // The class exists once tao has made a window; until then, try next time
  let Some(method) = AnyClass::get(c"TaoWindowDelegate")
    .and_then(|class| class.instance_method(sel!(windowShouldClose:)))
  else {
    return;
  };
  // SAFETY: same signature as tao's method: (self, _cmd, sender) -> BOOL.
  unsafe {
    let imp = std::mem::transmute::<
      extern "C-unwind" fn(&AnyObject, Sel, *mut AnyObject) -> Bool,
      Imp,
    >(should_close);
    method.set_implementation(imp);
  }
  CAUGHT.set(true);
}

/// Not handled yet: WebKitGTK fullscreens the window itself; WKWebView's
/// element fullscreen is not wired up.
pub fn watch_page_fullscreen(_webview: &WebView, _request: FullscreenRequest) -> Result<()> {
  Ok(())
}

pub fn window_handle(window: &Window) -> i64 {
  window.ns_window() as i64
}

pub fn prepare_html(_html: &str) -> Result<Option<HtmlFallback>> {
  Ok(None)
}
