import { BONE_COUNT } from "./rig";

export const VERTEX_SHADER = `#version 300 es
precision highp float;

layout(location = 0) in vec3 a_position;
layout(location = 1) in vec2 a_uv;
layout(location = 2) in vec4 a_bounds;
layout(location = 3) in vec3 a_normal;
layout(location = 4) in float a_bone;
layout(location = 5) in vec4 a_color;

uniform mat4 u_bones[${BONE_COUNT}];
uniform float u_bias[${BONE_COUNT}];
uniform float u_raise;
uniform mat4 u_view;
uniform mat4 u_projection;
uniform vec3 u_ambientUp;
uniform vec3 u_ambientDown;
uniform vec3 u_sun;
uniform vec3 u_sunDirection;
uniform float u_lit;

centroid out vec2 v_uv;
out vec4 v_bounds;
out vec4 v_color;

invariant gl_Position;

void main() {
  int bone = int(a_bone + 0.5);
  mat4 pose = u_bones[bone];
  vec3 eye = (u_view * (pose * vec4(a_position, 1.0))).xyz;
  eye *= 1.0 + (u_bias[bone] - u_raise) * 0.0004;
  gl_Position = u_projection * vec4(eye, 1.0);

  vec3 normal = normalize(mat3(pose) * a_normal);
  vec3 light = mix(u_ambientDown, u_ambientUp, normal.y * 0.5 + 0.5)
    + u_sun * max(dot(normal, u_sunDirection), 0.0);

  v_uv = a_uv;
  v_bounds = a_bounds;
  v_color = vec4(a_color.rgb * mix(vec3(1.0), light, u_lit), a_color.a);
}
`;

export const FRAGMENT_SHADER = `#version 300 es
precision highp float;

uniform sampler2D u_texture;
uniform sampler2D u_glint;
uniform vec2 u_textureSize;
uniform float u_smooth;
uniform float u_solid;
uniform float u_opacity;
uniform vec4 u_glintShift;

centroid in vec2 v_uv;
in vec4 v_bounds;
in vec4 v_color;

out vec4 fragment;

vec4 texelAt(vec2 uv, vec2 width) {
  vec2 seam = floor(uv + 0.5);
  vec2 sharp = seam + clamp((uv - seam) / width, -0.5, 0.5);
  vec2 point = mix(sharp, uv, u_smooth);
  point = clamp(point, v_bounds.xy + 0.5, v_bounds.zw - 0.5);
  return textureLod(u_texture, point / u_textureSize, 0.0);
}

vec4 sampleSkin() {
  vec2 width = max(fwidth(v_uv), vec2(0.0001));
  if (max(width.x, width.y) < 1.4) return texelAt(v_uv, width);

  vec2 near = width * 0.25;
  vec2 half_width = width * 0.5;
  return 0.25 * (
    texelAt(v_uv + vec2(-near.x, -near.y), half_width) +
    texelAt(v_uv + vec2(near.x, -near.y), half_width) +
    texelAt(v_uv + vec2(-near.x, near.y), half_width) +
    texelAt(v_uv + vec2(near.x, near.y), half_width)
  );
}

void main() {
  vec4 color = sampleSkin();
  if (color.a < mix(0.004, 0.5, u_solid)) discard;

  if (u_glintShift.z > 0.0) {
    vec2 uv = v_uv * u_glintShift.z + u_glintShift.xy;
    vec3 shine = texture(u_glint, uv).rgb * u_glintShift.w * color.a;
    fragment = vec4(shine, 0.0);
    return;
  }

  if (u_solid > 0.5) color = vec4(color.rgb / color.a, 1.0);

  fragment = vec4(color.rgb * v_color.rgb, color.a) * v_color.a * u_opacity;
}
`;

export const SKY_VERTEX_SHADER = `#version 300 es
precision highp float;

uniform vec4 u_corners;

out vec2 v_plane;

void main() {
  vec2 corner = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  v_plane = mix(u_corners.xy, u_corners.zw, corner);
  gl_Position = vec4(corner * 2.0 - 1.0, 0.999999, 1.0);
}
`;

export const SKY_FRAGMENT_SHADER = `#version 300 es
precision highp float;

uniform mat3 u_toWorld;
uniform vec3 u_zenith;
uniform vec3 u_horizon;
uniform vec3 u_ground;
uniform vec3 u_disc;
uniform vec3 u_discDirection;
uniform float u_discSize;
uniform float u_stars;

in vec2 v_plane;

out vec4 fragment;

float hash(vec3 cell) {
  vec3 p = fract(cell * vec3(0.1031, 0.1030, 0.0973));
  p += dot(p, p.yxz + 33.33);
  return fract((p.x + p.y) * p.z);
}

void main() {
  vec3 ray = normalize(u_toWorld * vec3(v_plane, -1.0));
  vec3 sky = ray.y > 0.0
    ? mix(u_horizon, u_zenith, pow(ray.y, 0.55))
    : mix(u_horizon, u_ground, smoothstep(0.0, 0.35, -ray.y));

  if (u_stars > 0.0) {
    vec3 cell = floor(ray * 46.0);
    float seed = hash(cell);
    float spread = length(fract(ray * 46.0) - 0.5);
    sky += u_stars * step(0.985, seed) * smoothstep(0.24, 0.08, spread) * (0.4 + 0.6 * fract(seed * 91.0));
  }

  if (u_discSize > 0.0) {
    vec3 side = normalize(cross(vec3(0.0, 1.0, 0.0), u_discDirection));
    vec3 up = cross(u_discDirection, side);
    vec2 flat_ray = vec2(dot(ray, side), dot(ray, up));
    float facing = step(0.0, dot(ray, u_discDirection));
    float edge = max(abs(flat_ray.x), abs(flat_ray.y));
    float blur = max(fwidth(edge), 0.0005);
    sky = mix(sky, u_disc, facing * (1.0 - smoothstep(u_discSize - blur, u_discSize + blur, edge)));
  }

  fragment = vec4(sky, 1.0);
}
`;
