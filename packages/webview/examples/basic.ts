import { Webview } from "../src";

const webview = new Webview({ title: "Basic" });
webview.setHTML(
  `<h1>Hello from ${process.versions.bun ? "Bun" : "Node"}!</h1>`
);
await webview.run();
console.log("window closed");
