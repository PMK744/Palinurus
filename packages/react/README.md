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

## Client scripts (WebGL, canvas, page-side code)

Some work has to happen in the page, at the page's frame rate: drawing on a
`<canvas>` with WebGL2 or WebGPU, three.js scenes, measuring layout. A
component attaches a **client script** to one of its elements with
`useClientScript`. The script runs in the page against that element. The
component keeps rendering in Bun and sends the script props, and the script
can send messages back.

```tsx
import { useRef, useState } from "react";
import { useClientScript, type ClientScript } from "@palinurus/react";

// Runs in the page. Define it at module level: it is sent as source, so it
// can't use imports or outer variables.
const spin: ClientScript<{ speed: number }, HTMLCanvasElement> = (
  canvas,
  context
) => {
  const gl = canvas.getContext("webgl2")!;
  let frame = requestAnimationFrame(function draw(now) {
    // ...draw with context.props.speed (always the latest props)...
    frame = requestAnimationFrame(draw);
  });
  context.send({ ready: true });
  return {
    update: (props) => {}, // optional: called when props change
    dispose: () => cancelAnimationFrame(frame) // on unmount or element removal
  };
};

function Scene() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [speed, setSpeed] = useState(1);
  useClientScript(
    canvas,
    spin,
    { speed },
    { onMessage: (m) => console.log(m) }
  );
  return <canvas ref={canvas} width={640} height={480} />;
}
```

To use imports, such as three.js or your own helpers, put the script in its
own module with `defineClientScript` and import it like any other module.
The module is bundled for the browser with `Bun.build` on first use, then
cached:

```tsx
// scene.client.ts
import { defineClientScript } from "@palinurus/react";
import { createProgram } from "./gl";

export default defineClientScript<{ scale: number }, HTMLCanvasElement>(
  import.meta,
  (canvas, context) => {
    const gl = canvas.getContext("webgl2")!;
    const program = createProgram(gl /* ... */);
    // ...
  }
);

// app.tsx
import Scene from "./scene.client";

useClientScript(canvas, Scene, { scale }); // props are type-checked against the script
```

`defineClientScript` tags the function with its module path (`import.meta`).
When the module is bundled for the page, `@palinurus/react` is replaced by a
one-line stub, so the renderer isn't shipped to the page.

The module is also imported in Bun like any other import. If one of its
imports can't load outside a browser (it touches `window` or `document` at
import time), don't import the module. Load it by path instead:

```tsx
const Scene = clientModule<{ scale: number }>(
  new URL("./scene.client.ts", import.meta.url)
);
```

How it behaves:

- Props must be JSON-serializable. They are only sent when their JSON changes.
- A client module can only import `defineClientScript` from
  `@palinurus/react`, which is the only export the page-side stub provides.
- Each script's source is sent to the page once per page load. Scripts are
  re-attached with their latest props after a reload.
- Errors thrown in a client script are printed in Bun's console, since the page
  console isn't visible.
- WebGL2 works on every platform. WebGPU depends on the engine: WebView2 has
  it, and WKWebView/WebKitGTK depend on the OS version.
- With `bun`, client modules are bundled from source the first time they're
  used. For single-file executables, build with `palinurus build app.tsx
--outfile app`: it bundles them at build time and puts the bundles in the
  app's code, because an executable has no source files to bundle.

## Limitations

- Handlers run after the native event, so `event.preventDefault()` can't
  cancel it. The page always cancels `submit` events with a handler and clicks
  on `<a>` elements that have an `onClick`.
- `event.target` is a snapshot (`value`, `checked`, `name`, `tagName`…), not a
  live DOM node. Layout reads such as `getBoundingClientRect()` aren't
  available in Bun; do them in a client script and `send` the result.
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
  client/                    page runtime (serialized function), page scripts, HTML shell
  hooks/                     useClientScript
  scripts/                   client modules and the script registry (inline + Bun.build)
  build/                     AppBuilder and the build-time client module bundling
  enums/ types/ constants/   OperationCode, Namespace, ScriptKind, payload types, defaults
bin/palinurus.ts             `palinurus build` CLI
examples/
  counter.tsx  file-browser.tsx  webgl.tsx  webgl-module/
tests/
  smoke.tsx          rendering: clicks, typing, styles, SVG, refs, reload
  client-script.tsx  client scripts: inline, modules, messages, errors, WebGL, reload
  compile.ts         builds fixtures/compiled-app.tsx and runs the executable
  helpers.ts         shared test helpers
```

## Scripts

```sh
bun examples/counter.tsx
bun examples/file-browser.tsx
bun examples/webgl.tsx               # inline WebGL2 client script
bun examples/webgl-module/main.tsx   # bundled client module with imports
bun bin/palinurus.ts build examples/webgl.tsx --outfile webgl   # executable
bun run test     # smoke, client scripts, and a compiled executable
bun run check    # tsc
bun run format   # prettier
```
