// The app compiled by tests/compile.ts. It renders two client modules (one
// imported, one loaded by URL) and prints what the page shows, then exits.
import { useRef } from "react";
import { ReactWebview, clientModule, useClientScript } from "../../src";
import type { ClientScript } from "../../src";
import Imported from "./module.client";

const ByUrl = clientModule<{ count: number }>(
  new URL("./module.client.ts", import.meta.url)
);

const reporter: ClientScript<null, HTMLElement> = (_element, context) => {
  setTimeout(
    () =>
      context.send({
        imported: document.querySelector("#m")?.textContent ?? null,
        url: document.querySelector("#u")?.textContent ?? null
      }),
    2000
  );
};

function App() {
  const m = useRef<HTMLDivElement>(null);
  const u = useRef<HTMLDivElement>(null);
  const r = useRef<HTMLDivElement>(null);
  useClientScript(m, Imported, { count: 7 });
  useClientScript(u, ByUrl, { count: 8 });
  useClientScript(r, reporter, null, {
    onMessage: (msg) => {
      console.log("REPORT", JSON.stringify(msg));
      webview.destroy();
    }
  });
  return (
    <main>
      <div id="m" ref={m} />
      <div id="u" ref={u} />
      <div ref={r} />
    </main>
  );
}
const webview = new ReactWebview({ title: "compiled app" });
webview.render(<App />);
await webview.run();
