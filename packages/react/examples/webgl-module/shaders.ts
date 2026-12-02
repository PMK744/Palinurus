// Shaders for scene.client.ts, imported and bundled with it.

export const vertexShader = `#version 300 es
in vec2 position;
out vec2 uv;
void main() {
  uv = position * 0.5 + 0.5;
  gl_Position = vec4(position, 0.0, 1.0);
}`;

export const fragmentShader = `#version 300 es
precision highp float;
in vec2 uv;
uniform float time;
uniform float scale;
out vec4 outColor;
void main() {
  vec2 p = uv * scale;
  float v = sin(p.x + time) + sin(p.y + time * 0.7) + sin(p.x + p.y + time * 1.3);
  outColor = vec4(0.5 + 0.5 * cos(v + vec3(0.0, 2.0, 4.0)), 1.0);
}`;
