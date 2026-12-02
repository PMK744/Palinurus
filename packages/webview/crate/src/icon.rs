//! Window icons, decoded from image bytes (PNG, ICO, JPEG or BMP).

use napi::{Error, Result};
use tao::window::{Icon, Window};

use crate::error::to_napi;

/// Decode image bytes into a window icon.
pub fn decode(bytes: &[u8]) -> Result<Icon> {
  let image = image::load_from_memory(bytes)
    .map_err(|e| Error::from_reason(format!("Invalid icon image: {e}")))?
    .into_rgba8();
  let (width, height) = image.dimensions();
  Icon::from_rgba(image.into_raw(), width, height).map_err(to_napi)
}

/// Set the window icon, and the taskbar icon on Windows.
pub fn apply(window: &Window, icon: Icon) {
  #[cfg(target_os = "windows")]
  {
    use tao::platform::windows::WindowExtWindows;
    window.set_taskbar_icon(Some(icon.clone()));
  }
  // macOS has no window icons; the Dock shows the application's icon.
  window.set_window_icon(Some(icon));
}
