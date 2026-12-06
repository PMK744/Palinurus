// Automated check of the icon, shortcut and fullscreen options.
//
// - icon: on Windows, asks the window for its icon with WM_GETICON.
// - reload / find: dispatches synthetic shortcuts and checks they are
//   cancelled and still reach page listeners. Synthetic events never reload
//   or open the find bar, so this checks the blocking script, not a real key.
// - fullscreen: toggles it from the app and from the page, and on Windows
//   checks that the window covers the screen.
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

/**
 * For each shortcut: whether the page cancels it, and whether a page
 * listener registered after the blocking script still receives it.
 */
const ShortcutsScript = `
  let received = 0;
  document.addEventListener("keydown", () => received++);
  const press = (init) => {
    const event = new KeyboardEvent("keydown", { ...init, cancelable: true, bubbles: true });
    const before = received;
    // Dispatched on <html>, so it passes through window and document. The
    // script runs in <head>, before <body> exists.
    document.documentElement.dispatchEvent(event);
    return { cancelled: event.defaultPrevented, received: received > before };
  };
  report({
    f5: press({ key: "F5" }),
    ctrlR: press({ key: "r", ctrlKey: true }),
    ctrlShiftR: press({ key: "R", ctrlKey: true, shiftKey: true }),
    metaR: press({ key: "r", metaKey: true }),
    f3: press({ key: "F3" }),
    shiftF3: press({ key: "F3", shiftKey: true }),
    ctrlF: press({ key: "f", ctrlKey: true }),
    metaF: press({ key: "f", metaKey: true }),
    ctrlG: press({ key: "g", ctrlKey: true }),
    plainR: press({ key: "r" }),
    plainF: press({ key: "f" })
  });
`;

/**
 * The shortcuts blocked by `reload: false` and `find: false`.
 */
const BlockedKeys = [
  "f5",
  "ctrlR",
  "ctrlShiftR",
  "metaR",
  "f3",
  "shiftF3",
  "ctrlF",
  "metaF",
  "ctrlG"
];

type Shortcuts = Record<string, { cancelled: boolean; received: boolean }>;

const checks: Array<[string, boolean]> = [];
const check = (name: string, ok: boolean) => checks.push([name, ok]);
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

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
 * Loads a page and resolves with the first value it reports.
 */
function load<T>(webview: Webview, script: string): Promise<T> {
  return new Promise((resolve) => {
    webview.bind("report", (result: T) => resolve(result));
    webview.setHTML(`<script>${script}</script>`);
  });
}

/**
 * Evaluates an expression in the page and resolves with its value.
 */
function query<T>(webview: Webview, expression: string): Promise<T> {
  return new Promise((resolve) => {
    webview.bind("answer", (value: T) => {
      webview.unbind("answer");
      resolve(value);
    });
    webview.eval(
      `Promise.resolve(${expression}).then(answer, (e) => answer("error: " + e.message))`
    );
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
  const ICON_BIG = 1n;
  const icon = user32.symbols.SendMessageW(
    webview.unsafeWindowHandle,
    WM_GETICON,
    ICON_BIG,
    0n
  );
  user32.close();
  return BigInt(icon) !== 0n;
}

/**
 * Gets whether a window covers the primary screen, on Windows.
 */
async function coversScreen(webview: Webview): Promise<boolean> {
  const { dlopen, FFIType, ptr } = await import("bun:ffi");
  const user32 = dlopen("user32.dll", {
    GetWindowRect: { args: [FFIType.u64, FFIType.ptr], returns: FFIType.i32 },
    GetSystemMetrics: { args: [FFIType.i32], returns: FFIType.i32 }
  });
  const rect = new Int32Array(4);
  user32.symbols.GetWindowRect(webview.unsafeWindowHandle, ptr(rect));
  const [left = 0, top = 0, right = 0, bottom = 0] = rect;
  const width = user32.symbols.GetSystemMetrics(0); // SM_CXSCREEN
  const height = user32.symbols.GetSystemMetrics(1); // SM_CYSCREEN
  user32.close();
  return (
    left <= 0 && top <= 0 && right - left >= width && bottom - top >= height
  );
}

const timeout = setTimeout(() => {
  process.stderr.write("FAIL: timed out\n");
  for (const [name, ok] of checks) {
    process.stderr.write(`${ok ? "ok  " : "FAIL"} ${name}\n`);
  }
  process.exit(1);
}, 45000);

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

// Shortcuts are cancelled only when disabled, and always reach the page
const locked = create({ title: "shortcuts off", reload: false, find: false });
const lockedRun = locked.run();
const blocked = await load<Shortcuts>(locked, ShortcutsScript);
check(
  "reload and find shortcuts cancelled",
  BlockedKeys.every((key) => blocked[key]?.cancelled === true)
);
check(
  "blocked shortcuts still reach page listeners",
  BlockedKeys.every((key) => blocked[key]?.received === true)
);
check(
  "other keys untouched",
  blocked.plainR?.cancelled === false && blocked.plainF?.cancelled === false
);
locked.destroy();
await lockedRun;

const open = create({ title: "shortcuts on" });
const openRun = open.run();
const allowed = await load<Shortcuts>(open, ShortcutsScript);
check(
  "shortcuts allowed by default",
  BlockedKeys.every((key) => allowed[key]?.cancelled === false)
);

// Fullscreen from the app
open.setFullscreen(true);
await sleep(300);
check("setFullscreen(true)", open.isFullscreen);
if (process.platform === "win32") {
  check("fullscreen window covers the screen", await coversScreen(open));
}
open.setFullscreen(false);
await sleep(300);
check("setFullscreen(false)", !open.isFullscreen);

// Fullscreen from the page follows into the window
const entered = await query<string>(
  open,
  "document.documentElement.requestFullscreen().then(() => 'ok')"
);
await sleep(500);
check(
  "page requestFullscreen fullscreens the window",
  entered === "ok" && open.isFullscreen
);
await query(open, "document.exitFullscreen().then(() => 'ok')");
await sleep(500);
check("page exitFullscreen restores the window", !open.isFullscreen);
open.destroy();
await openRun;

// Starting in fullscreen
const starting = create({ title: "starts fullscreen", fullscreen: true });
check("fullscreen option", starting.isFullscreen);
starting.destroy();

// The page can not enter fullscreen when it is not allowed
const denied = create({ title: "fullscreen denied", allowFullscreen: false });
const deniedRun = denied.run();
const refused = await load<{ enabled: boolean; result: string }>(
  denied,
  `document.documentElement.requestFullscreen().then(
     () => report({ enabled: document.fullscreenEnabled, result: "entered" }),
     (e) => report({ enabled: document.fullscreenEnabled, result: e.name })
   );`
);
await sleep(300);
check(
  "allowFullscreen: false refuses the page",
  refused.enabled === false &&
    refused.result === "TypeError" &&
    !denied.isFullscreen
);
denied.destroy();
await deniedRun;

clearTimeout(timeout);

const failed = checks.filter(([, ok]) => !ok);
for (const [name, ok] of checks) console.log(`${ok ? "ok  " : "FAIL"} ${name}`);
console.log(failed.length === 0 ? "PASS" : "FAIL");
process.exit(failed.length === 0 ? 0 : 1);
