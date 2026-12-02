//! The page-side JS bridge and helpers that generate calls into it.

/// Script injected into every page; defines `window.__rwv`.
pub const BRIDGE_JS: &str = include_str!("bridge.js");

/// Script that stops the page from being reloaded with F5, Ctrl+R or Cmd+R
/// (with or without Shift). It runs in the capture phase, before page
/// handlers; cancelling the keydown stops the browser's reload.
pub const DISABLE_RELOAD_JS: &str = r#"window.addEventListener("keydown", function (event) {
  var key = event.key;
  var reloadKey = key === "F5" || ((event.ctrlKey || event.metaKey) && (key === "r" || key === "R"));
  if (reloadKey) {
    event.preventDefault();
    event.stopImmediatePropagation();
  }
}, true);"#;

/// Encode a Rust string as a JS string literal.
pub fn js_string(value: &str) -> String {
  serde_json::Value::String(value.to_owned()).to_string()
}

/// Script that exposes `window[name]` as a bound function.
pub fn bind_script(name: &str) -> String {
  format!("window.__rwv && window.__rwv.bind({});", js_string(name))
}

/// Script that removes a bound function from `window`.
pub fn unbind_script(name: &str) -> String {
  format!("window.__rwv && window.__rwv.unbind({});", js_string(name))
}

/// Script that settles a pending bound call.
///
/// `result_json` is parsed and re-serialized so only a JSON value (never
/// arbitrary script) can be spliced into the page. An empty string means
/// `undefined`.
pub fn reply_script(id: &str, status: i32, result_json: &str) -> serde_json::Result<String> {
  let result = if result_json.is_empty() {
    "undefined".to_owned()
  } else {
    serde_json::from_str::<serde_json::Value>(result_json)?.to_string()
  };
  Ok(format!(
    "window.__rwv && window.__rwv.reply({}, {status}, {result});",
    js_string(id)
  ))
}
