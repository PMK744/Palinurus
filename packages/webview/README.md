# @palinurus/webview

Native webview windows for Bun, written in Rust and exposed with
[napi-rs](https://napi.rs). It is a Rust rewrite of `webview-bun`: instead of
loading the C++ `webview` library over FFI, it uses
[tao](https://github.com/tauri-apps/tao) for windows and
[wry](https://github.com/tauri-apps/wry) for the web view (WebView2 on
Windows, WKWebView on macOS, WebKitGTK on Linux).

```ts
import { SizeHint, Webview } from "@palinurus/webview";

const webview = new Webview({
  title: "Hello",
  size: { width: 800, height: 600, hint: SizeHint.None }
});
webview.bind("add", (a: number, b: number) => a + b); // page: await add(1, 2)
webview.setHTML("<h1>Hello</h1>");
await webview.run(); // resolves when the window closes
```

## Layout

```
crate/                 Rust addon (cargo workspace member)
  src/lib.rs           module map + exports
  src/event_loop.rs    per-thread tao event loop, `pumpEvents()`
  src/webview/
    class.rs           `NativeWebview`, the class exported to JS (thin)
    state.rs           window + web view state and behaviour
    registry.rs        live webviews, for routing window events
  src/bridge.js        script injected into pages (`window.__rwv`)
  src/bridge.rs        helpers that generate calls into the bridge
  src/options.rs       `WebviewOptions`, `SizeHint`
  src/platform/        Windows / macOS / GTK specifics
src/                   TypeScript API (each folder has an index.ts barrel)
  webview/webview.ts   `Webview` class (public API)
  scheduler/           `Scheduler`: pumps the native loop without blocking JS
  ipc/ipc-codec.ts     `IpcCodec`: decodes page calls, encodes results
  enums/               `SizeHint`
  types/               `WebviewProperties`, `WindowSize`, callbacks, `IpcCall`
  constants/           `DefaultWebviewProperties`, `DefaultIdleWait`
  native/              loads the compiled addon (static per-platform requires)
native/                napi build output: the .node binary (gitignored) and
                       index.d.ts (committed, so TypeScript works without a build)
examples/              runnable examples
tests/smoke.ts         automated end-to-end check
```

## How it works

- **Event loop.** One tao event loop per thread, shared by all windows.
  `run()` doesn't block: the scheduler calls `pumpEvents(idleWaitMs)` from
  `setImmediate`, so timers, I/O and async bindings keep working, and several
  windows can run at once. Tune with `Scheduler.idleWait`. On Windows the idle
  wait is done with `MsgWaitForMultipleObjectsEx` rather than tao's
  `ControlFlow::WaitUntil`. tao's wait thread can post a wake-up message after
  `pumpEvents` returns; when WebView2 later runs its own message loop (while
  creating a web view) that message reaches tao outside its event loop and
  panics.
- **Lazy web view.** wry only accepts init scripts at build time, so the web
  view is built on the first pump. `init()`/`bind()` called before `run()`
  become real init scripts; calls after that are also applied to the current
  page.
- **Bindings.** `bridge.js` defines `window[name]` → `ipc.postMessage`.
  Messages are queued in Rust, drained by `takeMessages()`, dispatched in
  `Webview.dispatchMessages`, and settled with `return(id, status, json)`. The JSON is
  re-parsed in Rust so only data, never script, reaches the page.
- **Loading the addon.** `src/native/load-native-binding.ts` has one branch per
  platform. Each `require` is a string literal inside a `try`: first
  `native/webview.<platform>.node` (local build), then
  `@palinurus/webview-<platform>` (the npm package). The literals let
  `bun build --compile` see the binary and embed it in the executable, and
  the `try` lets it skip the binaries that aren't installed. Keep them
  literal; computed paths can't be embedded.

## Scripts

```sh
bun run build         # release build into native/
bun run build:debug
bun run check         # clippy + tsc
bun run format        # prettier (serenity style: double quotes, no trailing commas)
bun run test          # tests/smoke.ts (round trip) and tests/options.ts (icon, shortcuts, fullscreen)
bun examples/bind.ts
```

Requires Rust 1.92+ (pinned in `rust-toolchain.toml`). On Linux install the
WebKitGTK 4.1 dev packages wry needs.

## Differences from webview-bun

- `new Webview(Partial<WebviewProperties>)`, merged over `DefaultWebviewProperties`.
- `setTitle()`/`setSize()` methods instead of `title`/`size` setters.
- Each app gets its own profile folder (cookies, localStorage, cache) in the
  platform's app data directory, named after its entry script
  (`%LOCALAPPDATA%\palinurus\<app>-<hash>` on Windows). WebView2's own default
  is one folder per executable, which every Bun app would share, and two apps
  that start the browser with different settings then fail with "resource in
  use". Set `dataDirectory` to choose the folder yourself.
- If the web view fails to start, `run()` rejects with the reason.
- `debug` is replaced by `devtools` (default `true`); `contextMenu: false` hides
  the browser's right-click menu (native on Windows, a `contextmenu` init script
  on macOS/Linux).
- `run()` returns a Promise instead of blocking; `runNonBlocking`/`pump` are
  no longer needed.
- `icon` takes the bytes of a PNG, ICO, JPEG or BMP image (for example
  `await Bun.file("icon.png").bytes()`), decoded in Rust. It is the window icon,
  and also the taskbar icon on Windows. macOS has no window icons. `setIcon()`
  changes it later.
- `reload: false` blocks F5, Ctrl+R and Cmd+R, and `find: false` blocks the find
  bar (F3, Ctrl+F, Cmd+F, Ctrl+G), each with or without Shift. A keydown
  listener that runs before the page's own cancels the browser's default
  action. It doesn't stop the event, so page listeners and React `onKeyDown`
  still receive the keys. The context menu's "Reload" item still works; hide
  the menu with `contextMenu: false`.
- `fullscreen: true` starts the window in borderless fullscreen;
  `setFullscreen()` and `isFullscreen` control it later.
- `allowFullscreen` (default `true`) lets the page's Fullscreen API
  (`element.requestFullscreen()`, a video's fullscreen button) put the whole
  window in fullscreen. Leaving page fullscreen (Esc, `exitFullscreen()`)
  restores the window, and `setFullscreen(false)` also exits page fullscreen.
  With `false` the page can't enter fullscreen, like an iframe without
  `allowfullscreen`. Following the page into fullscreen is implemented for
  WebView2 (Windows); WebKitGTK fullscreens the window itself; it isn't wired
  up for macOS yet.
- Errors thrown from bound functions reject with `{ name, message }`.
