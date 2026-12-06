//! The page-side JS bridge and helpers that generate calls into it.

/// Script injected into every page; defines `window.__rwv`.
pub const BRIDGE_JS: &str = include_str!("bridge.js");

/// Script that cancels the browser's own handling of some shortcuts:
/// reload (F5, Ctrl/Cmd+R) and find (F3, Ctrl/Cmd+F, Ctrl/Cmd+G), each with
/// or without Shift. It only calls `preventDefault`, so page handlers (and
/// React `onKeyDown`) still receive the keys.
///
/// Returns None when no shortcut is blocked.
pub fn blocked_shortcuts_script(block_reload: bool, block_find: bool) -> Option<String> {
  if !block_reload && !block_find {
    return None;
  }
  Some(format!(
    r#"(function () {{
  var blockReload = {block_reload};
  var blockFind = {block_find};
  window.addEventListener("keydown", function (event) {{
    var key = event.key;
    var letter = typeof key === "string" ? key.toLowerCase() : "";
    var modifier = event.ctrlKey || event.metaKey;
    var reload = key === "F5" || (modifier && letter === "r");
    var find = key === "F3" || (modifier && (letter === "f" || letter === "g"));
    if ((blockReload && reload) || (blockFind && find)) event.preventDefault();
  }}, true);
}})();"#
  ))
}

/// Script that refuses the page's Fullscreen API, like an iframe without
/// `allowfullscreen`.
pub const DISABLE_FULLSCREEN_JS: &str = r#"(function () {
  var refuse = function () {
    return Promise.reject(new TypeError("Fullscreen is not allowed in this webview."));
  };
  Element.prototype.requestFullscreen = refuse;
  if (Element.prototype.webkitRequestFullscreen) {
    Element.prototype.webkitRequestFullscreen = function () {};
  }
  Object.defineProperty(Document.prototype, "fullscreenEnabled", {
    configurable: true,
    get: function () { return false; }
  });
})();"#;

/// Script that leaves the page's fullscreen element, if any.
pub const EXIT_PAGE_FULLSCREEN_JS: &str =
  "document.fullscreenElement && document.exitFullscreen().catch(function () {});";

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
