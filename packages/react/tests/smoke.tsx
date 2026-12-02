// Automated end-to-end check: clicks, controlled input, styles, SVG, refs,
// conditional rendering and recovery after a page reload.
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { useEffect, useRef, useState } from "react";

import { ReactWebview } from "../src";

function App() {
  const [count, setCount] = useState(0);
  const [text, setText] = useState("");
  const input = useRef<HTMLInputElement>(null);

  // Refs expose element methods that run in the page
  useEffect(() => input.current?.focus(), []);

  return (
    <div className="app" onClick={() => setCount((n) => n + 100)}>
      <button
        id="inc"
        onClick={(event) => {
          event.stopPropagation();
          setCount((n) => n + 1);
        }}
      >
        count {count}
      </button>
      <input
        id="in"
        ref={input}
        value={text}
        onChange={(event) => setText(event.target.value.toUpperCase())}
      />
      <p id="echo">{text}</p>
      {count >= 2 && (
        <span id="done" style={{ color: "red", marginTop: 4 }}>
          done
        </span>
      )}
      <svg viewBox="0 0 10 10">
        <circle cx={5} cy={5} r={4} strokeWidth={2} />
      </svg>
    </div>
  );
}

// A private profile, so other webview apps can not interfere
const webview = new ReactWebview({
  title: "react smoke",
  dataDirectory: mkdtempSync(join(tmpdir(), "rwv-smoke-"))
});

// Record focus() calls: whether the element actually gets focus depends on
// the window being in the foreground, which a test can not guarantee
webview.init(`
  window.__focusCalls = [];
  const focus = HTMLElement.prototype.focus;
  HTMLElement.prototype.focus = function (...args) {
    window.__focusCalls.push(this.id);
    return focus.apply(this, args);
  };
`);

// Evaluates an expression in the page and resolves with its value
const pending = new Map<number, (value: unknown) => void>();
let nextQuery = 0;
webview.bind("answer", (id: number, value: unknown) =>
  pending.get(id)?.(value)
);
const query = (expression: string) =>
  new Promise<unknown>((resolve) => {
    const id = nextQuery++;
    pending.set(id, resolve);
    webview.eval(`answer(${id}, (() => (${expression}))())`);
  });

// Polls the page until an expression is truthy
const waitFor = async (expression: string) => {
  for (let i = 0; i < 100; i++) {
    if (await query(expression)) return;
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error(`Timed out waiting for ${expression}`);
};

const snapshot = () =>
  query(`({
    button: document.querySelector("#inc")?.textContent,
    done: document.querySelector("#done")?.getAttribute("style"),
    echo: document.querySelector("#echo")?.textContent,
    input: document.querySelector("#in")?.value,
    focused: window.__focusCalls.includes("in") ? "in" : "",
    className: document.querySelector(".app") !== null,
    svg: document.querySelector("svg")?.namespaceURI,
    stroke: document.querySelector("circle")?.getAttribute("stroke-width")
  })`);

webview.render(<App />);
const running = webview.run();
const timeout = setTimeout(() => {
  console.error("FAIL: timed out");
  process.exit(1);
}, 30000);

// Wait for the tree, then click twice and type "hi"
await waitFor(`document.querySelector("#inc")`);
webview.eval(
  `document.querySelector("#inc").click(); document.querySelector("#inc").click();`
);
await waitFor(`document.querySelector("#done")`);
webview.eval(`
  const el = document.querySelector("#in");
  el.value = "h"; el.dispatchEvent(new Event("input", { bubbles: true }));
  el.value = "hi"; el.dispatchEvent(new Event("input", { bubbles: true }));
`);
await waitFor(`document.querySelector("#echo").textContent === "HI"`);
const before = await snapshot();

// Reload the page, the host re-sends the whole tree
webview.eval("location.reload()");
await new Promise((r) => setTimeout(r, 300));
await waitFor(`document.querySelector("#done")`);
const after = await snapshot();

clearTimeout(timeout);
webview.destroy();
await running;

const expected = {
  button: "count 2",
  done: "color: red; margin-top: 4px;",
  echo: "HI",
  input: "HI",
  focused: "in",
  className: true,
  svg: "http://www.w3.org/2000/svg",
  stroke: "2"
};
// Focus is not restored after a reload, the effect only ran on mount
const ok =
  JSON.stringify(before) === JSON.stringify(expected) &&
  JSON.stringify({ ...(after as object), focused: "in" }) ===
    JSON.stringify(expected);
console.log(ok ? "PASS" : "FAIL");
if (!ok) console.log({ before, after, expected });
process.exit(ok ? 0 : 1);
