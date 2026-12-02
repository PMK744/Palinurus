export const vertexShader = `#version 300 es
in vec3 position;
in vec3 normal;
in vec3 color;
uniform mat4 projection;
uniform mat4 model;
out vec3 vColor;
out vec3 vNormal;
void main() {
  vColor = color;
  vNormal = mat3(model) * normal;
  gl_Position = projection * model * vec4(position, 1.0);
}`;

export const fragmentShader = `#version 300 es
precision highp float;
in vec3 vColor;
in vec3 vNormal;
out vec4 outColor;
void main() {
  vec3 light = normalize(vec3(0.4, 0.6, 1.0));
  float brightness = 0.35 + 0.65 * max(dot(normalize(vNormal), light), 0.0);
  outColor = vec4(vColor * brightness, 1.0);
}`;
