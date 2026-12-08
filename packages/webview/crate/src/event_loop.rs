//! The per-thread event loop.
//!
//! tao allows one event loop per thread, so it lives in a thread-local and is
//! shared by every webview created on that thread. Instead of blocking in
//! `EventLoop::run`, JS calls [`pump_events`] repeatedly; that keeps the JS
//! event loop (timers, promises, I/O) alive while windows are open.

use std::{
  cell::RefCell,
  collections::HashSet,
  rc::Rc,
  time::{Duration, Instant},
};

use napi::Result;
use napi_derive::napi;
use tao::{
  event::{Event, WindowEvent},
  event_loop::{ControlFlow, EventLoop, EventLoopBuilder},
  platform::run_return::EventLoopExtRunReturn,
  window::WindowId,
};

use crate::{
  platform,
  webview::{registry, WebviewState},
};

thread_local! {
  static EVENT_LOOP: RefCell<Option<EventLoop<()>>> = const { RefCell::new(None) };
}

fn create_event_loop() -> EventLoop<()> {
  #[allow(unused_mut)]
  let mut builder = EventLoopBuilder::new();
  #[cfg(target_os = "windows")]
  {
    // Allows webviews inside worker threads, each with its own loop.
    use tao::platform::windows::EventLoopBuilderExtWindows;
    builder.with_any_thread(true);
  }
  builder.build()
}

/// Run `f` with this thread's event loop, creating it on first use.
pub fn with_event_loop<R>(f: impl FnOnce(&mut EventLoop<()>) -> R) -> R {
  EVENT_LOOP.with(|cell| {
    let mut slot = cell.borrow_mut();
    f(slot.get_or_insert_with(create_event_loop))
  })
}

/// Process one round of OS events, waiting at most `wait` for one to arrive.
/// Returns the windows the user asked to close.
fn pump_once(wait: Duration) -> HashSet<WindowId> {
  let mut close_requested = HashSet::new();
  let mut rounds = 0u32;
  // Whether the platform was asked to end `run_return` (see
  // `platform::leave_tao_waiting`)
  let mut leaving = false;

  with_event_loop(|event_loop| {
    event_loop.run_return(|event, _target, control_flow| match event {
      Event::WindowEvent {
        window_id,
        event: WindowEvent::CloseRequested | WindowEvent::Destroyed,
        ..
      } => {
        close_requested.insert(window_id);
        *control_flow = ControlFlow::Exit;
      }
      // End of one full round of events: optionally wait once, then return.
      Event::RedrawEventsCleared => {
        rounds += 1;
        *control_flow = if rounds == 1 && !wait.is_zero() && close_requested.is_empty() {
          ControlFlow::WaitUntil(Instant::now() + wait)
        } else if leaving || platform::leave_tao_waiting() {
          leaving = true;
          ControlFlow::Wait
        } else {
          ControlFlow::Exit
        };
      }
      _ => {}
    });
  });

  close_requested
}

/// Process pending OS/window events for every webview on this thread.
///
/// Waits up to `wait_ms` milliseconds for an event when none are pending, then
/// returns. Returns the number of webviews still open.
#[napi]
pub fn pump_events(wait_ms: Option<u32>) -> Result<u32> {
  let webviews: Vec<Rc<RefCell<WebviewState>>> = registry::live();

  // Web views are built lazily; make sure they exist before showing pages.
  // A web view that fails to build closes its window and keeps the error.
  for webview in &webviews {
    webview.borrow_mut().ensure_webview_or_close();
  }

  // Wait for events, natively where tao's wait is unsafe (Windows)
  let wait = Duration::from_millis(u64::from(wait_ms.unwrap_or(0)));
  let tao_wait = if platform::wait_for_events(wait) {
    Duration::ZERO
  } else {
    wait
  };
  // The platform's own pump, if it has one, reports windows by handle
  let (close_requested, close_handles) = match platform::pump(tao_wait) {
    Some(handles) => (HashSet::new(), handles),
    None => (pump_once(tao_wait), Vec::new()),
  };

  let mut open = 0;
  for webview in &webviews {
    let mut state = webview.borrow_mut();
    let by_id = state
      .window_id()
      .is_some_and(|id| close_requested.contains(&id));
    let by_handle = !close_handles.is_empty()
      && state
        .window()
        .is_ok_and(|window| close_handles.contains(&platform::window_handle(window)));
    if by_id || by_handle {
      state.close();
    }
    if !state.is_closed() {
      state.apply_fullscreen_request();
      open += 1;
    }
  }
  Ok(open)
}
