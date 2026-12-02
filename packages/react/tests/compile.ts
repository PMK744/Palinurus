// Automated check of compiled executables: builds tests/fixtures/compiled-app.tsx
// with `palinurus build`, runs the executable from an empty folder, and checks
// that both client modules (bundled at build time) ran in the page.
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { AppBuilder } from "../src";

const directory = mkdtempSync(join(tmpdir(), "palinurus-compile-"));
const outfile = join(
  directory,
  process.platform === "win32" ? "app.exe" : "app"
);

// Build the app
await AppBuilder.build({
  entry: fileURLToPath(new URL("./fixtures/compiled-app.tsx", import.meta.url)),
  outfile
});

// Run it from the empty folder
const child = Bun.spawn([outfile], {
  cwd: directory,
  stdout: "pipe",
  stderr: "pipe"
});
const timeout = setTimeout(() => child.kill(), 30000);
const output = await new Response(child.stdout).text();
await child.exited;
clearTimeout(timeout);

// Check the report
const line = output.split("\n").find((text) => text.startsWith("REPORT "));
const report = line ? JSON.parse(line.slice("REPORT ".length)) : null;
const ok =
  report?.imported === "module count 7" && report?.url === "module count 8";

console.log(`${ok ? "ok  " : "FAIL"} client modules run in the executable`);
if (!ok) console.log(output, await new Response(child.stderr).text());
console.log(ok ? "PASS" : "FAIL");
process.exit(ok ? 0 : 1);
