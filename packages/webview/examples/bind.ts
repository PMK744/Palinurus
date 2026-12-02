import { Webview } from "../src";

const webview = new Webview({ title: "Bindings" });

let counter = 0;
webview.bind("press", (a: string, b: number, c: string) => {
  console.log("press:", a, b, c);
  return { times: ++counter };
});
webview.bind("slow", async (ms: number) => {
  await new Promise((r) => setTimeout(r, ms));
  return `waited ${ms}ms`;
});
webview.bind("fail", () => {
  throw new Error("nope");
});
webview.bind("log", (...args: unknown[]) => console.log("page:", ...args));

webview.setHTML(`
  <button onclick="press('pressed', 123, new Date()).then(r => log(r))">press</button>
  <button onclick="slow(500).then(log)">slow</button>
  <button onclick="fail().catch(e => log('rejected', e))">fail</button>
`);
await webview.run();
