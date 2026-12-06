// Spinning-cube benchmark. The cube is drawn with WebGL2 by an inline client
// script running in the page at full speed, while React in Bun controls it
// through props and shows the frame rate the page reports back.
import { useRef, useState } from "react";

import { ReactWebview, useClientScript } from "../../src";
import { SizeHint } from "@palinurus/webview";

import { scene, type SceneStats } from "./scene";
import { fragmentShader, vertexShader } from "./shaders";

// Sent to the scene as a prop; module level so it's the same object each render
const shaders = { vertexShader, fragmentShader };

const css = `
  html, body, #root { margin: 0; height: 100%; background: #12141a; overflow: hidden; }
  canvas { display: block; width: 100%; height: 100%; }
  .hud {
    position: fixed; top: 12px; left: 12px; padding: 8px 10px; border-radius: 6px;
    background: rgba(0, 0, 0, 0.6); color: #9ef0a0; white-space: pre;
    font: 13px/1.4 ui-monospace, Consolas, monospace;
  }
  .hud p { display: flex; gap: 8px; align-items: center; margin: 6px 0 0; }
  .hud button {
    font: inherit; color: inherit; cursor: pointer;
    background: #1e2a20; border: 1px solid #3c5a3e; border-radius: 4px; padding: 2px 8px;
  }
  .hud button.on { background: #3c5a3e; color: #fff; }
`;

// requestAnimationFrame is tied to the display refresh rate by default. These
// Chromium flags let WebView2 draw frames as fast as the GPU can. They must be
// set before the web view starts, and only apply on Windows (WebView2).
process.env.WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS =
  "--disable-gpu-vsync --disable-frame-rate-limit";

// The frame cap the cube starts with: frames per second, or 0 for no cap
const DefaultFpsLimit = 60;
const FpsLimits = [30, 60, 120, 144, 165, 240, 0];

const window = new ReactWebview({
  title: "Spinning Cube - WebGL2",
  contextMenu: false,
  reload: false,
  devtools: false,
  allowFullscreen: true,
  size: {
    hint: SizeHint.Fixed,
    width: 800,
    height: 600,
  },
  document: { css },
});

const Cube = () => {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [speed, setSpeed] = useState(1.2);
  const [paused, setPaused] = useState(false);
  const [fpsLimit, setFpsLimit] = useState(DefaultFpsLimit);
  const [stats, setStats] = useState<SceneStats>({ fps: 0, frameMs: 0 });

  useClientScript(
    canvas,
    scene,
    { speed, paused, fpsLimit, shaders },
    {
      onMessage: (data: SceneStats) => setStats(data),
    },
  );

  return (
    <>
      <canvas ref={canvas} />
      <div className="hud">
        {`${Math.round(stats.fps)} fps (${stats.frameMs.toFixed(2)} ms)`}
        <p>
          <button onClick={() => setPaused(!paused)}>
            {paused ? "Play" : "Pause"}
          </button>
          <input
            type="range"
            min={0}
            max={10}
            step={0.1}
            value={speed}
            onChange={(event) => setSpeed(Number(event.target.value))}
          />
        </p>
        <p>
          cap
          {FpsLimits.map((limit) => (
            <button
              key={limit}
              className={limit === fpsLimit ? "on" : undefined}
              onClick={() => setFpsLimit(limit)}
            >
              {limit || "∞"}
            </button>
          ))}
        </p>
      </div>
    </>
  );
};

window.render(<Cube />);
window.setFullscreen(true);

await window.run();
