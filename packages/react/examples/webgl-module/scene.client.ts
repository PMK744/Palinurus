// A client module: its default export is a client script defined with
// defineClientScript, so main.tsx can simply import it. The module is bundled
// for the browser with its imports, then run in the page against the canvas.
import { defineClientScript } from "../../src";

import { createProgram } from "./gl";
import { fragmentShader, vertexShader } from "./shaders";

export interface SceneProps {
  scale: number;
  paused: boolean;
}

export default defineClientScript<SceneProps, HTMLCanvasElement>(
  import.meta,
  (canvas, context) => {
    const gl = canvas.getContext("webgl2");
    if (!gl) throw new Error("WebGL2 is not available.");

    const program = createProgram(gl, vertexShader, fragmentShader);

    // A full-screen quad
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]),
      gl.STATIC_DRAW
    );
    const position = gl.getAttribLocation(program, "position");
    gl.enableVertexAttribArray(position);
    gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);

    const time = gl.getUniformLocation(program, "time");
    const scale = gl.getUniformLocation(program, "scale");

    let elapsed = 0;
    let last = performance.now();
    let frame = 0;

    const render = (now: number) => {
      // Read the latest props from React every frame
      if (!context.props.paused) elapsed += (now - last) / 1000;
      last = now;

      canvas.width = canvas.clientWidth * devicePixelRatio;
      canvas.height = canvas.clientHeight * devicePixelRatio;
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.useProgram(program);
      gl.uniform1f(time, elapsed);
      gl.uniform1f(scale, context.props.scale);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

      frame = requestAnimationFrame(render);
    };
    frame = requestAnimationFrame(render);

    return {
      dispose: () => cancelAnimationFrame(frame)
    };
  }
);
