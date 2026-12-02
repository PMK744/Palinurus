// Automated end-to-end check of client scripts: inline and module scripts,
// props updates, messages back to Bun, error reporting, WebGL availability,
// disposal on unmount and re-attachment after a page reload.
import { useRef, useState } from "react";

import { clientModule, useClientScript } from "../src";
import ImportedModule from "./fixtures/module.client";
import {
  createPageQueries,
  createTestWebview,
  failAfter,
  sleep
} from "./helpers";

import type { ClientScript } from "../src";

/**
 * Writes its props into the element and reports back once attached.
 */
const labeler: ClientScript<{ text: string }, HTMLElement> = (
  element,
  context
) => {
  element.dataset.attached = "yes";
  element.textContent = context.props.text;
  context.send({ attached: context.props.text });

  return {
    update: (props) => (element.textContent = props.text),
    dispose: () => {
      const page = window as unknown as { __disposed?: number };
      page.__disposed = (page.__disposed ?? 0) + 1;
    }
  };
};

/**
 * Reports whether WebGL2 is available on the canvas.
 */
const webglProbe: ClientScript<null, HTMLCanvasElement> = (canvas, context) => {
  context.send({ webgl2: canvas.getContext("webgl2") !== null });
};

/**
 * Throws, to check that errors are reported to Bun.
 */
const broken: ClientScript = () => {
  throw new Error("broken on purpose");
};

// The same module, loaded by URL instead of imported
const UrlModule = clientModule<{ count: number }>(
  new URL("./fixtures/module.client.ts", import.meta.url)
);

function Labeled({ text }: { text: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useClientScript(
    ref,
    labeler,
    { text },
    {
      onMessage: (message) => messages.push(message)
    }
  );
  return <div id="labeled" ref={ref} />;
}

function App() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const module = useRef<HTMLDivElement>(null);
  const urlModule = useRef<HTMLDivElement>(null);
  const brokenRef = useRef<HTMLDivElement>(null);
  const [text, setText] = useState("first");
  const [count, setCount] = useState(1);
  const [shown, setShown] = useState(true);
  const [webgl, setWebgl] = useState("unknown");

  useClientScript(canvas, webglProbe, null, {
    onMessage: (message: { webgl2: boolean }) =>
      setWebgl(String(message.webgl2))
  });
  useClientScript(module, ImportedModule, { count });
  useClientScript(urlModule, UrlModule, { count: count * 10 });
  useClientScript(brokenRef, broken, null);

  controls = { setText, setCount, setShown };

  return (
    <main>
      {shown && <Labeled text={text} />}
      <div id="module" ref={module} />
      <div id="url-module" ref={urlModule} />
      <div ref={brokenRef} />
      <canvas ref={canvas} width={16} height={16} />
      <p id="webgl">{webgl}</p>
    </main>
  );
}

const messages: Array<unknown> = [];
let controls: {
  setText(text: string): void;
  setCount(count: number): void;
  setShown(shown: boolean): void;
};

// Capture errors reported from the page
const errors: Array<string> = [];
const consoleError = console.error;
console.error = (...args: Array<unknown>) => {
  errors.push(args.map(String).join(" "));
};

const checks: Array<[string, boolean]> = [];
const check = (name: string, ok: boolean) => checks.push([name, ok]);
const step = (name: string) => process.stdout.write(`... ${name}\n`);

const webview = createTestWebview("client scripts");
const { query, waitFor } = createPageQueries(webview);
const cancel = failAfter(40000, () =>
  [
    ...checks.map(([name, ok]) => `${ok ? "ok  " : "FAIL"} ${name}`),
    "Captured errors:",
    ...errors
  ].join("\n")
);

webview.render(<App />);
const running = webview.run();

// Inline script attaches and reports back
step("inline script");
await waitFor(`document.querySelector("#labeled")?.dataset.attached === "yes"`);
check("inline script attached", true);
await waitFor(`document.querySelector("#labeled").textContent === "first"`);
await sleep(200);
check(
  "message reached Bun",
  JSON.stringify(messages[0]) === JSON.stringify({ attached: "first" })
);

// Props updates reach the script
step("props update");
controls!.setText("second");
await waitFor(`document.querySelector("#labeled").textContent === "second"`);
check("props update", true);

// Module scripts are bundled with their imports and updated, whether the
// module is imported (defineClientScript) or loaded by URL (clientModule)
step("module script");
await waitFor(
  `document.querySelector("#module").textContent === "module count 1"`
);
await waitFor(
  `document.querySelector("#url-module").textContent === "module count 10"`
);
controls!.setCount(2);
await waitFor(
  `document.querySelector("#module").textContent === "module count 2"`
);
await waitFor(
  `document.querySelector("#url-module").textContent === "module count 20"`
);
check("imported module script bundled and updated", true);
check("url module script bundled and updated", true);

// WebGL2 is available to client scripts
step("webgl");
await waitFor(`document.querySelector("#webgl").textContent !== "unknown"`);
check(
  "webgl2 available",
  (await query(`document.querySelector("#webgl").textContent`)) === "true"
);

// Errors thrown in the page are reported to Bun
step("errors");
await sleep(300);
check(
  "script error reported",
  errors.some((line) => line.includes("broken on purpose"))
);

// Unmounting disposes the script
step("dispose");
controls!.setShown(false);
await waitFor(`document.querySelector("#labeled") === null`);
await waitFor(`window.__disposed === 1`);
check("dispose on unmount", true);

// After a reload the scripts are attached again with the latest props
step("reload");
controls!.setShown(true);
await waitFor(`document.querySelector("#labeled")?.textContent === "second"`);
webview.eval("location.reload()");
await sleep(300);
await waitFor(`document.querySelector("#labeled")?.dataset.attached === "yes"`);
check(
  "re-attached after reload",
  (await query(`document.querySelector("#labeled").textContent`)) ===
    "second" &&
    (await query(`document.querySelector("#module").textContent`)) ===
      "module count 2"
);

cancel();
webview.destroy();
await running;
console.error = consoleError;

// Report
const failed = checks.filter(([, ok]) => !ok);
for (const [name, ok] of checks) console.log(`${ok ? "ok  " : "FAIL"} ${name}`);
console.log(failed.length === 0 ? "PASS" : "FAIL");
process.exit(failed.length === 0 ? 0 : 1);
