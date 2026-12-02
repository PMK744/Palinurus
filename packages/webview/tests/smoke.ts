// Automated check: bind round-trip (sync, async, rejection) then close.
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { Webview } from "../src";

// A private profile, so other webview apps can not interfere
const webview = new Webview({
  dataDirectory: mkdtempSync(join(tmpdir(), "wv-smoke-")),
  title: "smoke",
  devtools: false,
  contextMenu: false
});
const results: unknown[] = [];

webview.bind("add", (a: number, b: number) => a + b);
webview.bind("later", async () => "async-ok");
webview.bind("boom", () => {
  throw new Error("boom");
});
webview.bind("report", (r: unknown) => {
  results.push(r);
  webview.destroy();
});
webview.init("window.__initRan = true;");
webview.setHTML(`<script>
  (async () => {
    const out = { init: window.__initRan === true };
    out.add = await add(2, 3);
    out.later = await later();
    try { await boom(); } catch (e) { out.boom = e.message; }
    report(out);
  })();
</script>`);

const timeout = setTimeout(() => {
  console.error("FAIL: timed out");
  process.exit(1);
}, 15000);
await webview.run();
clearTimeout(timeout);

const expected = JSON.stringify({
  init: true,
  add: 5,
  later: "async-ok",
  boom: "boom"
});
const actual = JSON.stringify(results[0]);
console.log(actual === expected ? "PASS" : `FAIL: ${actual}`);
process.exit(actual === expected ? 0 : 1);
