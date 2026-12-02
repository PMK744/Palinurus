// WebGL in the page, driven by React state in Bun.
//
// The component renders in Bun. The client script below runs in the page
// against the <canvas> and draws every frame there, so rendering never waits
// on Bun. Speed and color are React state, sent to the script as props; the
// script reports its frame rate back with context.send.
import { useRef, useState } from "react";

import { ReactWebview, useClientScript } from "../src";

import type { ClientScript } from "../src";

interface TriangleProps {
  speed: number;
  color: string;
}

/**
 * Draws a spinning triangle. Runs in the page: self-contained, no imports.
 */
const spinningTriangle: ClientScript<TriangleProps, HTMLCanvasElement> = (
  canvas,
  context
) => {
  const gl = canvas.getContext("webgl2");
  if (!gl) {
    context.send({ error: "WebGL2 is not available." });
    return;
  }

  // Compile a shader, throwing its log on failure
  const compile = (type: number, source: string) => {
    const shader = gl.createShader(type) as WebGLShader;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      throw new Error(gl.getShaderInfoLog(shader) ?? "Shader error");
    }
    return shader;
  };

  // Link the program
  const program = gl.createProgram() as WebGLProgram;
  gl.attachShader(
    program,
    compile(
      gl.VERTEX_SHADER,
      `#version 300 es
      in vec2 position;
      uniform float angle;
      uniform float aspect;
      void main() {
        float c = cos(angle), s = sin(angle);
        vec2 p = mat2(c, s, -s, c) * position;
        gl_Position = vec4(p.x / aspect, p.y, 0.0, 1.0);
      }`
    )
  );
  gl.attachShader(
    program,
    compile(
      gl.FRAGMENT_SHADER,
      `#version 300 es
      precision mediump float;
      uniform vec3 color;
      out vec4 outColor;
      void main() { outColor = vec4(color, 1.0); }`
    )
  );
  gl.linkProgram(program);

  // Upload the triangle
  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(
    gl.ARRAY_BUFFER,
    new Float32Array([0, 0.7, -0.6, -0.4, 0.6, -0.4]),
    gl.STATIC_DRAW
  );
  const position = gl.getAttribLocation(program, "position");
  gl.enableVertexAttribArray(position);
  gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);

  const uniforms = {
    angle: gl.getUniformLocation(program, "angle"),
    aspect: gl.getUniformLocation(program, "aspect"),
    color: gl.getUniformLocation(program, "color")
  };

  let angle = 0;
  let last = performance.now();
  let frames = 0;
  let fpsStart = last;
  let frame = 0;

  const render = (now: number) => {
    // Match the drawing buffer to the displayed size
    const width = Math.round(canvas.clientWidth * devicePixelRatio);
    const height = Math.round(canvas.clientHeight * devicePixelRatio);
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }

    // Advance by the latest speed from React
    angle += ((now - last) / 1000) * context.props.speed;
    last = now;

    // Parse the latest color from React, such as "#4f8cff"
    const hex = parseInt(context.props.color.slice(1), 16);
    const rgb = [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255].map(
      (channel) => channel / 255
    );

    gl.viewport(0, 0, width, height);
    gl.clearColor(0.07, 0.07, 0.1, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.useProgram(program);
    gl.uniform1f(uniforms.angle, angle);
    gl.uniform1f(uniforms.aspect, width / height);
    gl.uniform3f(uniforms.color, rgb[0] ?? 1, rgb[1] ?? 1, rgb[2] ?? 1);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    // Report the frame rate once per second
    frames++;
    if (now - fpsStart >= 1000) {
      context.send({ fps: Math.round((frames * 1000) / (now - fpsStart)) });
      frames = 0;
      fpsStart = now;
    }

    frame = requestAnimationFrame(render);
  };
  frame = requestAnimationFrame(render);

  return {
    dispose() {
      cancelAnimationFrame(frame);
      gl.deleteProgram(program);
    }
  };
};

const colors = ["#4f8cff", "#ff6b6b", "#5ad19a", "#f5c542"];

function App() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [speed, setSpeed] = useState(1.5);
  const [color, setColor] = useState(colors[0] as string);
  const [status, setStatus] = useState("starting…");

  useClientScript(
    canvas,
    spinningTriangle,
    { speed, color },
    {
      onMessage: (message: { fps?: number; error?: string }) =>
        setStatus(message.error ?? `${message.fps} fps`)
    }
  );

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
      <p>
        <label>
          Speed {speed.toFixed(1)}{" "}
          <input
            type="range"
            min={0}
            max={10}
            step={0.1}
            value={speed}
            onChange={(event) => setSpeed(Number(event.target.value))}
          />
        </label>
      </p>
      <p style={{ display: "flex", gap: 8 }}>
        {colors.map((value) => (
          <button
            key={value}
            onClick={() => setColor(value)}
            style={{
              width: 32,
              height: 32,
              background: value,
              border: value === color ? "3px solid white" : "none",
              borderRadius: 6
            }}
          />
        ))}
      </p>
      <p>{status} · drawn in the page, state in Bun</p>
    </main>
  );
}

const webview = new ReactWebview({
  title: "WebGL",
  document: { css: "body { margin: 0; background: #111; }" }
});
webview.render(<App />);
await webview.run();
