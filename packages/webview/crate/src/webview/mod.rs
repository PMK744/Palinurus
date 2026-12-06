//! The `NativeWebview` class and the state behind it.

mod class;
pub mod registry;
mod state;

pub use class::NativeWebview;
pub use state::{FullscreenRequest, WebviewState};
