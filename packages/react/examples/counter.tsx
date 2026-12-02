import { useState } from "react";

import { SizeHint } from "@palinurus/webview";

import { ReactWebview } from "../src";

function log(...args: unknown[]) {
  console.log(...args);
}

const webview = new ReactWebview({
  title: "Counter",
  size: { width: 400, height: 300, hint: SizeHint.None },
  devtools: true
});

function Counter({ initialCount }: { initialCount?: number }) {
  const [count, setCount] = useState(initialCount ?? 0);

  const increment = () => {
    setCount((prev) => prev + 1);
    log("incremented to", count + 1);

    // If the count is a multiple of 5, temporarily show a new html page in the webview, then return to the counter after 2 seconds.
    log(
      (count + 1) % 5 === 0
        ? "count is a multiple of 5"
        : "count is not a multiple of 5"
    );
    if ((count + 1) % 5 === 0) {
      webview.render(
        <main style={{ fontFamily: "system-ui", padding: 24 }}>
          <h1>Count is a multiple of 5!</h1>
          <p>Returning to the counter in 2 seconds...</p>
        </main>
      );
      setTimeout(() => {
        webview.render(<Counter initialCount={count + 1} />);
      }, 2000);
    }
  };

  return (
    <main style={{ fontFamily: "system-ui", padding: 24 }}>
      <h1>Clicked {count} times</h1>
      <button onClick={() => increment()}>Click me</button>
    </main>
  );
}

webview.bind("test", (...args: unknown[]) => log("page:", ...args));

webview.render(<Counter />);
await webview.run();
