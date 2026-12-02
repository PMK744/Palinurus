import { Webview } from "../src";

// F12 / Ctrl+Shift+I do nothing and right-click shows no browser menu.
const webview = new Webview({
  title: "Locked down",
  devtools: false,
  contextMenu: false
});

webview.setHTML("<h1>Try F12 or right-click</h1>");

webview.navigate("https://example.com");

await webview.run();
