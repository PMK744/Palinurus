// The spinning cube, drawn with WebGL2. This is an inline client script, not
// a client module: the page receives only the function's source, so
// everything it needs is defined inside it and it can't use imports. (That's
// also why it works in a compiled executable.)
import type { ClientScript } from "@palinurus/react";

export interface SceneProps {
  /**
   * Radians per second of the cube's spin.
   */
  speed: number;
  paused: boolean;
  /**
   * Frames per second to draw at most, or 0 for as fast as possible.
   */
  fpsLimit: number;
  /**
   * The GLSL sources, from shaders.ts. Passed as props because the script
   * can't import them. Read once, when the script starts.
   */
  shaders: {
    vertexShader: string;
    fragmentShader: string;
  };
}

export interface SceneStats {
  fps: number;
  frameMs: number;
}

/**
 * Draws the spinning cube with WebGL2. Runs in the page.
 * Helpers are defined inside the function, since outer variables and imports
 * don't exist in the page.
 */
export const scene: ClientScript<SceneProps, HTMLCanvasElement> = (
  canvas,
  context,
) => {
  // Shaders come from props (shaders.ts): imports do not exist in the page
  const { vertexShader, fragmentShader } = context.props.shaders;

  // Compiles and links the shader program
  const createProgram = (gl: WebGL2RenderingContext) => {
    const program = gl.createProgram();
    for (const [type, source] of [
      [gl.VERTEX_SHADER, vertexShader],
      [gl.FRAGMENT_SHADER, fragmentShader],
    ] as const) {
      const shader = gl.createShader(type)!;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
        throw new Error(gl.getShaderInfoLog(shader) ?? "Shader error");
      }
      gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      throw new Error(gl.getProgramInfoLog(program) ?? "Link error");
    }
    return program;
  };

  // Column-major perspective matrix
  const perspective = (
    fov: number,
    aspect: number,
    near: number,
    far: number,
  ) => {
    const f = 1 / Math.tan(fov / 2);
    const nf = 1 / (near - far);
    return new Float32Array([
      f / aspect,
      0,
      0,
      0,
      0,
      f,
      0,
      0,
      0,
      0,
      (far + near) * nf,
      -1,
      0,
      0,
      2 * far * near * nf,
      0,
    ]);
  };

  // Column-major model matrix: rotation around Y then X, moved away from the camera
  const model = (x: number, y: number, distance: number) => {
    const cx = Math.cos(x);
    const sx = Math.sin(x);
    const cy = Math.cos(y);
    const sy = Math.sin(y);
    return new Float32Array([
      cy,
      sx * sy,
      -cx * sy,
      0,
      0,
      cx,
      sx,
      0,
      sy,
      -sx * cy,
      cx * cy,
      0,
      0,
      0,
      -distance,
      1,
    ]);
  };

  // Interleaved vertices (position, normal, color) and indices of a cube
  // with flat-shaded faces. Each face: outward normal and color.
  const faces: Array<[number[], number[]]> = [
    [
      [0, 0, 1],
      [0.95, 0.35, 0.35],
    ],
    [
      [0, 0, -1],
      [0.35, 0.8, 0.45],
    ],
    [
      [0, 1, 0],
      [0.35, 0.55, 0.95],
    ],
    [
      [0, -1, 0],
      [0.95, 0.8, 0.3],
    ],
    [
      [1, 0, 0],
      [0.75, 0.4, 0.9],
    ],
    [
      [-1, 0, 0],
      [0.3, 0.85, 0.85],
    ],
  ];
  const vertexData: number[] = [];
  const indexData: number[] = [];
  for (const [normal, color] of faces) {
    const axis = normal.findIndex((value) => value !== 0);
    const [u, v] = [0, 1, 2].filter((index) => index !== axis) as [
      number,
      number,
    ];
    const base = vertexData.length / 9;
    for (const [a, b] of [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ]) {
      const position = [0, 0, 0];
      position[axis] = normal[axis]!;
      position[u] = a!;
      position[v] = b!;
      vertexData.push(...position, ...normal, ...color);
    }
    indexData.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }

  const gl = canvas.getContext("webgl2", { antialias: true });
  if (!gl) throw new Error("WebGL2 is not available.");

  const program = createProgram(gl);
  gl.useProgram(program);

  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(vertexData), gl.STATIC_DRAW);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(
    gl.ELEMENT_ARRAY_BUFFER,
    new Uint16Array(indexData),
    gl.STATIC_DRAW,
  );

  // Interleaved: position (3), normal (3), color (3)
  for (const [name, offset] of [
    ["position", 0],
    ["normal", 12],
    ["color", 24],
  ] as const) {
    const location = gl.getAttribLocation(program, name);
    gl.enableVertexAttribArray(location);
    gl.vertexAttribPointer(location, 3, gl.FLOAT, false, 36, offset);
  }

  const projection = gl.getUniformLocation(program, "projection");
  const modelMatrix = gl.getUniformLocation(program, "model");
  gl.enable(gl.DEPTH_TEST);
  gl.clearColor(0.07, 0.08, 0.1, 1);

  let angle = 0;
  let last = performance.now();
  let frame = 0;

  // Frame counting for the stats sent to Bun
  let frames = 0;
  let reported = last;

  // When the next frame is due, under a frame limit
  let due = 0;

  const render = (now: number) => {
    frame = requestAnimationFrame(render);

    // Frame limit: skip callbacks until the next frame is due. Due times
    // advance by exact steps so the average rate matches the limit; after a
    // stall they restart from now instead of drawing a burst to catch up.
    const limit = context.props.fpsLimit;
    if (limit > 0) {
      const interval = 1000 / limit;
      // Half a millisecond early is close enough, given callback jitter
      if (now < due - 0.5) return;
      due = now - due > interval ? now + interval : due + interval;
    }

    // Always the latest props from Bun
    if (!context.props.paused)
      angle += ((now - last) / 1000) * context.props.speed;
    last = now;

    const width = canvas.clientWidth * devicePixelRatio;
    const height = canvas.clientHeight * devicePixelRatio;
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }

    gl.viewport(0, 0, width, height);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.uniformMatrix4fv(
      projection,
      false,
      perspective(Math.PI / 4, width / height, 0.1, 100),
    );
    gl.uniformMatrix4fv(modelMatrix, false, model(angle * 0.7, angle, 6));
    gl.drawElements(gl.TRIANGLES, indexData.length, gl.UNSIGNED_SHORT, 0);

    // Report twice a second, so messages don't compete with the frames
    frames++;
    if (now - reported >= 500) {
      const fps = (frames * 1000) / (now - reported);
      context.send({ fps, frameMs: 1000 / fps });
      frames = 0;
      reported = now;
    }
  };
  frame = requestAnimationFrame(render);

  return { dispose: () => cancelAnimationFrame(frame) };
};
