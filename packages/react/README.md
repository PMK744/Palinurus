# @palinurus/react

Render React components into a native webview. **The components run in
Bun**, not in the page: a custom React renderer (react-reconciler) keeps the
tree in Bun and mirrors it into the page's DOM. Page events are sent back to
your handlers.

```tsx
import { readdirSync } from "node:fs";
import { useState } from "react";
import { ReactWebview } from "@palinurus/react";

function App() {
  const [count, setCount] = useState(0);
  const files = readdirSync("."); // Node APIs work directly, no bindings

  return (
    <button onClick={() => setCount(count + 1)}>
      {count} clicks, {files.length} files
    </button>
  );
}

const webview = new ReactWebview({
  title: "App",
  document: { css: "body { font-family: system-ui }" }
});
webview.render(<App />);
await webview.run();
```

To render into an existing page (your own HTML, or a dev server URL), use
`createRoot(webview, { selector: "#app" }).render(<App />)` on a plain `Webview`.

## How it works

```
 Bun                                        Page (WebView2 / WebKit)
 ───────────────────────────────            ───────────────────────────
 React + reconciler                         window.__rwr (client runtime)
   host config ─▶ HostElement tree
                  │ changes become operations
                  ▼
   HostContainer ─ one eval per commit ───▶ apply([[Create…],[SetStyle…]…])
                                              │
   EventDispatcher ◀── __rwr_event(payload) ──┘ document listener per type
     capture → bubble, stopPropagation
```

- **Operations.** Nodes are created detached. When a subtree is attached to
  the mounted tree it is sent as one snapshot (create → children → props);
  after that only diffs are sent. Everything in a commit is batched into a
  single `eval`.
- **Reloads.** When the page (re)loads, its runtime calls `__rwr_ready` and the
  whole tree is re-sent, so F5 or navigation does not lose the UI.
- **Events.** The page installs one capture listener per event type on
  `document`, collects the listening elements on the event path and sends
  them with a JSON snapshot of the event. The host runs capture then bubble
  handlers, like react-dom. Discrete events (click, input, keydown…) flush
  their updates synchronously.
- **Controlled inputs.** `onChange` maps to the native `input` event. The page
  remembers values it sent, so the host echoing them back never moves the
  cursor or drops keystrokes typed in the meantime.
- **Refs.** `ref.current` is the host element. It has `focus()`, `blur()`,
  `click()`, `select()`, `scrollIntoView()` and `call(method, ...args)`, which
  run in the page.

## Limitations

- Handlers run after the native event, so `event.preventDefault()` can't
  cancel it. The page always cancels `submit` events with a handler and clicks
  on `<a>` elements that have an `onClick`.
- `event.target` is a snapshot (`value`, `checked`, `name`, `tagName`…), not a
  live DOM node. Layout reads such as `getBoundingClientRect()` aren't
  available in Bun.
- Libraries that need `react-dom` or touch `window`/`document` (most
  component libraries with portals or measurements) won't work. Plain JSX,
  hooks and CSS (including CSS frameworks via `document.head`) do. Suspense
  (hiding/unhiding) is implemented but not yet covered by the smoke test.
- No hydration or server components.

## Layout

```
src/
  webview/react-webview.ts   ReactWebview: Webview + render()
  root/webview-root.ts       WebviewRoot / createRoot: reconciler root + page wiring
  renderer/                  host config, reconciler instance, event priority
  nodes/                     HostNode tree: element, text, container (op batching)
  props/                     React props → attributes/properties/styles/listeners
  events/                    SyntheticEvent and the capture/bubble dispatcher
  client/                    page runtime (serialized function), scripts, HTML shell
  enums/ types/ constants/   OperationCode, Namespace, payload types, defaults
examples/
  counter.tsx  file-browser.tsx
tests/
  smoke.tsx    automated end-to-end check
```

## Scripts

```sh
bun examples/counter.tsx
bun examples/file-browser.tsx
bun run test             # tests/smoke.tsx: clicks, typing, styles, SVG, refs, reload
bun run check            # tsc
bun run format           # prettier
```
