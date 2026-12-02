//! Tracks every webview created on this thread so the event loop can route
//! window events to them. Holds weak references: dropping the JS object frees
//! the webview.

use std::{
  cell::RefCell,
  rc::{Rc, Weak},
};

use super::WebviewState;

thread_local! {
  static WEBVIEWS: RefCell<Vec<Weak<RefCell<WebviewState>>>> = const { RefCell::new(Vec::new()) };
}

pub fn register(state: &Rc<RefCell<WebviewState>>) {
  WEBVIEWS.with(|list| list.borrow_mut().push(Rc::downgrade(state)));
}

/// All webviews still referenced from JS. Prunes dropped entries.
pub fn live() -> Vec<Rc<RefCell<WebviewState>>> {
  WEBVIEWS.with(|list| {
    let mut list = list.borrow_mut();
    list.retain(|weak| weak.strong_count() > 0);
    list.iter().filter_map(Weak::upgrade).collect()
  })
}
