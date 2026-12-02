//! Native webview windows for Node and Bun, written purely in Rust.
//!
//! - Windowing: [`tao`]
//! - Web view: [`wry`] (WebView2 on Windows, WKWebView on macOS, WebKitGTK on Linux)
//! - JS bindings: napi-rs
//!
//! Module map:
//! - [`event_loop`]: the per-thread event loop and the `pumpEvents` export.
//! - [`webview`]: the `NativeWebview` class exported to JS and its state.
//! - [`bridge`]: the JS bridge injected into pages and script helpers.
//! - [`options`]: option/enum types shared with JS.
//! - [`icon`]: window icons decoded from image bytes.
//! - [`platform`]: OS-specific glue (building the web view, window handles).

#![deny(clippy::all)]

mod bridge;
mod error;
mod event_loop;
mod icon;
mod options;
mod platform;
mod webview;

pub use event_loop::pump_events;
pub use options::{SizeHint, WebviewOptions};
pub use webview::NativeWebview;
