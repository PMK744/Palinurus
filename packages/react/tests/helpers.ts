// Shared helpers for the end-to-end tests: a private webview profile, page
// queries, and polling.
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { ReactWebview } from "../src";

/**
 * Creates a webview with a private profile, so other webview apps (or
 * lingering WebView2 processes) can not interfere.
 * @param title The window title.
 * @returns The webview.
 */
export function createTestWebview(title: string): ReactWebview {
  return new ReactWebview({
    title,
    dataDirectory: mkdtempSync(join(tmpdir(), "palinurus-test-"))
  });
}

/**
 * Creates the page query helpers of a webview.
 * @param webview The webview.
 * @returns `query` evaluates an expression in the page, `waitFor` polls one
 * until it is truthy.
 */
export function createPageQueries(webview: ReactWebview) {
  const pending = new Map<number, (value: unknown) => void>();
  let next = 0;

  webview.bind("__testAnswer", (id: number, value: unknown) => {
    pending.get(id)?.(value);
    pending.delete(id);
  });

  const query = (expression: string) =>
    new Promise<unknown>((resolve) => {
      const id = next++;
      pending.set(id, resolve);
      webview.eval(`__testAnswer(${id}, (() => (${expression}))())`);
    });

  const waitFor = async (expression: string, timeout = 10000) => {
    const deadline = performance.now() + timeout;
    while (performance.now() < deadline) {
      if (await query(expression)) return;
      await sleep(100);
    }
    throw new Error(`Timed out waiting for: ${expression}`);
  };

  return { query, waitFor };
}

/**
 * Waits for a number of milliseconds.
 * @param ms The delay.
 */
export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Fails the test if it runs longer than a deadline.
 * @param ms The deadline.
 * @param report Extra details to print on timeout.
 * @returns A function that cancels the deadline.
 */
export function failAfter(ms: number, report?: () => string): () => void {
  const timer = setTimeout(() => {
    // Write directly, tests may replace console.error
    process.stderr.write(`FAIL: timed out\n${report?.() ?? ""}\n`);
    process.exit(1);
  }, ms);
  return () => clearTimeout(timer);
}
