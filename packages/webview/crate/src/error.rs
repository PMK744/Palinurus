//! Error conversion helpers.

use napi::Error;

/// Convert any displayable error into a JS `Error`.
pub fn to_napi<E: std::fmt::Display>(err: E) -> Error {
  Error::from_reason(err.to_string())
}

/// Error raised when a method is called after the window was closed.
pub fn destroyed() -> Error {
  Error::from_reason("webview has been destroyed")
}
