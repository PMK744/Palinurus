// Runs a client module (scene.client.ts and its imports, bundled with
// Bun.build) against a canvas, controlled by React state in Bun.
import { useRef, useState } from "react";

import { ReactWebview, useClientScript } from "../../src";

import Scene from "./scene.client";

function App() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [scale, setScale] = useState(8);
  const [paused, setPaused] = useState(false);

  useClientScript(canvas, Scene, { scale, paused });

  return (
    <main style={{ fontFamily: "system-ui", padding: 16, color: "#eee" }}>
      <canvas
        ref={canvas}
        style={{
          width: "100%",
          height: 360,
          display: "block",
          borderRadius: 8
        }}
      />
      <p style={{ display: "flex", gap: 12, alignItems: "center" }}>
        <button onClick={() => setPaused(!paused)}>
          {paused ? "Play" : "Pause"}
        </button>
        <label>
          Scale{" "}
          <input
            type="range"
            min={1}
            max={30}
            value={scale}
            onChange={(event) => setScale(Number(event.target.value))}
          />
        </label>
      </p>
    </main>
  );
}

const webview = new ReactWebview({
  title: "WebGL module",
  document: { css: "body { margin: 0; background: #111; }" }
});
webview.render(<App />);
await webview.run();
