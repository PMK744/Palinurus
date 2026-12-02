import { SizeHint, Webview } from "../src";

const a = new Webview({
  title: "Window A",
  size: { width: 600, height: 400, hint: SizeHint.None }
});
a.setHTML("<h1>A</h1>");
const b = new Webview({
  title: "Window B",
  size: { width: 600, height: 400, hint: SizeHint.None }
});
b.setHTML("<h1>B</h1>");

// Both windows run concurrently on the same event loop.
await Promise.all([a.run(), b.run()]);
console.log("both closed");
