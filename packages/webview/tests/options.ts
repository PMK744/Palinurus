// Automated check of the icon and reload options.
//
// - icon: on Windows, asks the window for its icon with WM_GETICON.
// - reload: false: dispatches synthetic reload shortcuts and checks they are
//   cancelled. Synthetic events never reload a page, so this checks the
//   blocking script, not a real key press.
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { Webview } from "../src";

import type { WebviewProperties } from "../src";

// A 1x1 PNG
const Png = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=",
  "base64"
);

const checks: Array<[string, boolean]> = [];
const check = (name: string, ok: boolean) => checks.push([name, ok]);

/**
 * Creates a webview with a private profile.
 */
function create(properties: Partial<WebviewProperties>): Webview {
  return new Webview({
    dataDirectory: mkdtempSync(join(tmpdir(), "palinurus-test-")),
    ...properties
  });
}

/**
 * Gets whether a window has a big icon, on Windows.
 */
async function hasIcon(webview: Webview): Promise<boolean> {
  const { dlopen, FFIType } = await import("bun:ffi");
  const user32 = dlopen("user32.dll", {
    SendMessageW: {
      args: [FFIType.u64, FFIType.u32, FFIType.u64, FFIType.i64],
      returns: FFIType.u64
    }
  });
  const WM_GETICON = 0x7f;
  const ICON_BIG = 1;
  const icon = user32.symbols.SendMessageW(
    webview.unsafeWindowHandle,
    WM_GETICON,
    BigInt(ICON_BIG),
    0n
  );
  user32.close();
  return BigInt(icon) !== 0n;
}

/**
 * Checks which reload shortcuts the page cancels.
 */
function reloadShortcuts(webview: Webview): Promise<Record<string, boolean>> {
  return new Promise((resolve) => {
    webview.bind("report", (result: Record<string, boolean>) =>
      resolve(result)
    );
    webview.setHTML(`<script>
      const cancelled = (init) => {
        const event = new KeyboardEvent("keydown", { ...init, cancelable: true, bubbles: true });
        window.dispatchEvent(event);
        return event.defaultPrevented;
      };
      report({
        f5: cancelled({ key: "F5" }),
        ctrlR: cancelled({ key: "r", ctrlKey: true }),
        ctrlShiftR: cancelled({ key: "R", ctrlKey: true, shiftKey: true }),
        metaR: cancelled({ key: "r", metaKey: true }),
        plainR: cancelled({ key: "r" })
      });
    </script>`);
  });
}

const timeout = setTimeout(() => {
  process.stderr.write("FAIL: timed out\n");
  process.exit(1);
}, 30000);

// An invalid icon fails before a window opens
let invalidError = "";
try {
  create({ icon: new Uint8Array([1, 2, 3]) });
} catch (error) {
  invalidError = String(error);
}
check("invalid icon throws", invalidError.includes("Invalid icon image"));

// Icons, checked on Windows only
const withIcon = create({ title: "icon", icon: Png });
const withoutIcon = create({ title: "no icon" });
if (process.platform === "win32") {
  check("icon from properties", await hasIcon(withIcon));
  check("no icon by default", !(await hasIcon(withoutIcon)));
  withoutIcon.setIcon(Png);
  check("setIcon", await hasIcon(withoutIcon));
}
withIcon.destroy();
withoutIcon.destroy();

// Reload shortcuts are cancelled only with reload: false
const locked = create({ title: "reload off", reload: false });
const lockedRun = locked.run();
const blocked = await reloadShortcuts(locked);
check(
  "reload shortcuts cancelled",
  blocked.f5 === true &&
    blocked.ctrlR === true &&
    blocked.ctrlShiftR === true &&
    blocked.metaR === true
);
check("other keys untouched", blocked.plainR === false);
locked.destroy();
await lockedRun;

const open = create({ title: "reload on" });
const openRun = open.run();
const allowed = await reloadShortcuts(open);
check(
  "reload allowed by default",
  allowed.f5 === false && allowed.ctrlR === false
);
open.destroy();
await openRun;

clearTimeout(timeout);

const failed = checks.filter(([, ok]) => !ok);
for (const [name, ok] of checks) console.log(`${ok ? "ok  " : "FAIL"} ${name}`);
console.log(failed.length === 0 ? "PASS" : "FAIL");
process.exit(failed.length === 0 ? 0 : 1);
