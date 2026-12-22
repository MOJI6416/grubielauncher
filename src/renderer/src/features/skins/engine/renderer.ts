import {
  depthRange,
  eyePosition,
  projectionMatrix,
  viewMatrix,
  type Camera,
  type TileWindow,
} from "./camera";
import { normalize, subtract, transformPoint, type Mat4, type Vec3 } from "./math";
import { VERTEX_STRIDE, type Mesh, type MeshPart } from "./mesh";
import { BONES, BONE_COUNT, BONE_DEPTH_BIAS } from "./rig";
import {
  FRAGMENT_SHADER,
  SKY_FRAGMENT_SHADER,
  SKY_VERTEX_SHADER,
  VERTEX_SHADER,
} from "./shaders";
import type { Texture } from "./texture";

export interface Light {
  ambientUp: Vec3;
  ambientDown: Vec3;
  sun: Vec3;
  sunDirection: Vec3;
}

export interface Sky {
  zenith: Vec3;
  horizon: Vec3;
  ground: Vec3;
  disc: Vec3;
  discDirection: Vec3;
  discSize: number;
  stars: number;
}

export interface Glint {
  texture: Texture;
  shift: [number, number];
  scale: number;
  strength: number;
}

export interface DrawItem {
  mesh: Mesh;
  texture: Texture;
  blended?: boolean;
  unlit?: boolean;
  raise?: number;
  opacity?: number;
  glint?: Glint;
}

export interface DrawGroup {
  bones: Float32Array;
  items: DrawItem[];
}

export interface Frame {
  camera: Camera;
  radius: number;
  light: Light;
  sky: Sky | null;
  background: Vec3 | null;
  groups: DrawGroup[];
}

interface MeshHandle {
  array: WebGLVertexArrayObject;
  vertices: WebGLBuffer;
  indices: WebGLBuffer;
  usedAt: number;
}

interface TextureHandle {
  texture: WebGLTexture;
  version: number;
  usedAt: number;
}

interface Program<Name extends string> {
  program: WebGLProgram;
  uniforms: Record<Name, WebGLUniformLocation | null>;
}

const SKIN_UNIFORMS = [
  "u_bones",
  "u_bias",
  "u_raise",
  "u_view",
  "u_projection",
  "u_ambientUp",
  "u_ambientDown",
  "u_sun",
  "u_sunDirection",
  "u_lit",
  "u_texture",
  "u_glint",
  "u_textureSize",
  "u_smooth",
  "u_solid",
  "u_opacity",
  "u_glintShift",
] as const;

const SKY_UNIFORMS = [
  "u_corners",
  "u_toWorld",
  "u_zenith",
  "u_horizon",
  "u_ground",
  "u_disc",
  "u_discDirection",
  "u_discSize",
  "u_stars",
] as const;

const BIAS = Float32Array.from(BONES, (name) => BONE_DEPTH_BIAS[name]);

const RESOURCE_IDLE_MS = 20_000;
const SWEEP_EVERY_MS = 5_000;

export class SkinRenderer {
  readonly canvas: HTMLCanvasElement;
  private readonly gl: WebGL2RenderingContext;
  private skin: Program<(typeof SKIN_UNIFORMS)[number]>;
  private sky: Program<(typeof SKY_UNIFORMS)[number]>;
  private meshes = new Map<Mesh, MeshHandle>();
  private textures = new Map<Texture, TextureHandle>();
  private sweptAt = 0;

  constructor() {
    this.canvas = document.createElement("canvas");
    this.canvas.width = 1;
    this.canvas.height = 1;

    const gl = this.canvas.getContext("webgl2", {
      alpha: true,
      antialias: true,
      depth: true,
      stencil: false,
      premultipliedAlpha: true,
      preserveDrawingBuffer: false,
    });
    if (!gl) throw new Error("WebGL 2 is not available");

    this.gl = gl;
    this.skin = this.createProgram(
      VERTEX_SHADER,
      FRAGMENT_SHADER,
      SKIN_UNIFORMS,
    );
    this.sky = this.createProgram(
      SKY_VERTEX_SHADER,
      SKY_FRAGMENT_SHADER,
      SKY_UNIFORMS,
    );
    this.setup();
  }

  get lost(): boolean {
    return this.gl.isContextLost();
  }

  get maxSize(): number {
    return this.gl.getParameter(this.gl.MAX_RENDERBUFFER_SIZE) as number;
  }

  restore(): void {
    this.meshes.clear();
    this.textures.clear();
    this.skin = this.createProgram(
      VERTEX_SHADER,
      FRAGMENT_SHADER,
      SKIN_UNIFORMS,
    );
    this.sky = this.createProgram(
      SKY_VERTEX_SHADER,
      SKY_FRAGMENT_SHADER,
      SKY_UNIFORMS,
    );
    this.setup();
  }

  resize(width: number, height: number): void {
    if (this.canvas.width !== width) this.canvas.width = width;
    if (this.canvas.height !== height) this.canvas.height = height;
  }

  dispose(): void {
    this.meshes.clear();
    this.textures.clear();
    this.gl.getExtension("WEBGL_lose_context")?.loseContext();
  }

  private setup(): void {
    const { gl } = this;
    gl.enable(gl.CULL_FACE);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.useProgram(this.skin.program);
    gl.uniform1i(this.skin.uniforms.u_texture, 0);
    gl.uniform1i(this.skin.uniforms.u_glint, 1);
    gl.uniform1fv(this.skin.uniforms.u_bias, BIAS);
  }

  private createProgram<Name extends string>(
    vertexSource: string,
    fragmentSource: string,
    names: readonly Name[],
  ): Program<Name> {
    const { gl } = this;
    const program = gl.createProgram();
    const shaders = [
      [gl.VERTEX_SHADER, vertexSource],
      [gl.FRAGMENT_SHADER, fragmentSource],
    ].map(([type, source]) => {
      const shader = gl.createShader(type as number);
      if (!shader) throw new Error("Could not create a shader");
      gl.shaderSource(shader, source as string);
      gl.compileShader(shader);
      gl.attachShader(program, shader);

      return shader;
    });
    gl.linkProgram(program);

    if (
      !gl.getProgramParameter(program, gl.LINK_STATUS) &&
      !gl.isContextLost()
    ) {
      const reason = [
        gl.getProgramInfoLog(program),
        ...shaders.map((shader) => gl.getShaderInfoLog(shader)),
      ]
        .filter(Boolean)
        .join("\n");
      throw new Error(`Could not link the skin shader: ${reason}`);
    }
    for (const shader of shaders) gl.deleteShader(shader);

    const uniforms = Object.fromEntries(
      names.map((name) => [name, gl.getUniformLocation(program, name)]),
    ) as Record<Name, WebGLUniformLocation | null>;

    return { program, uniforms };
  }

  render(frame: Frame, width: number, height: number, tile?: TileWindow): void {
    const { gl } = this;
    const now = performance.now();
    const aspect = tile ? this.tileAspect(width, height, tile) : width / height;
    const { near, far } = depthRange(frame.camera.distance, frame.radius);
    const view = viewMatrix(frame.camera);
    const projection = projectionMatrix(aspect, near, far, tile);

    gl.viewport(0, 0, width, height);
    gl.enable(gl.SCISSOR_TEST);
    gl.scissor(0, 0, width, height);
    gl.disable(gl.BLEND);
    gl.depthMask(true);
    const background = frame.background;
    gl.clearColor(
      background?.[0] ?? 0,
      background?.[1] ?? 0,
      background?.[2] ?? 0,
      background ? 1 : 0,
    );
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    if (frame.sky) this.drawSky(frame.sky, view, projection);

    const { uniforms } = this.skin;
    gl.useProgram(this.skin.program);
    gl.uniformMatrix4fv(uniforms.u_view, false, view);
    gl.uniformMatrix4fv(uniforms.u_projection, false, projection);
    gl.uniform3fv(uniforms.u_ambientUp, frame.light.ambientUp);
    gl.uniform3fv(uniforms.u_ambientDown, frame.light.ambientDown);
    gl.uniform3fv(uniforms.u_sun, frame.light.sun);
    gl.uniform3fv(uniforms.u_sunDirection, normalize(frame.light.sunDirection));
    gl.uniform4f(uniforms.u_glintShift, 0, 0, 0, 0);

    gl.uniform1f(uniforms.u_solid, 1);
    for (const group of frame.groups) {
      let ready = false;
      for (const item of group.items) {
        if (item.blended) continue;
        if (!ready) {
          gl.uniformMatrix4fv(uniforms.u_bones, false, group.bones);
          ready = true;
        }
        this.bindItem(item, now);
        gl.drawElements(
          gl.TRIANGLES,
          item.mesh.indices.length,
          gl.UNSIGNED_INT,
          0,
        );
      }
    }

    this.drawGlints(frame, now);
    this.drawBlended(frame, now);

    gl.bindVertexArray(null);
    gl.disable(gl.SCISSOR_TEST);
    this.sweep(now);
  }

  private tileAspect(
    width: number,
    height: number,
    tile: TileWindow,
  ): number {
    return (
      ((width / (tile.x1 - tile.x0)) * (tile.y1 - tile.y0)) / height
    );
  }

  private drawSky(sky: Sky, view: Mat4, projection: Mat4): void {
    const { gl } = this;
    const { program, uniforms } = this.sky;
    gl.useProgram(program);
    gl.uniform4f(
      uniforms.u_corners,
      (-1 + projection[8]) / projection[0],
      (-1 + projection[9]) / projection[5],
      (1 + projection[8]) / projection[0],
      (1 + projection[9]) / projection[5],
    );
    gl.uniformMatrix3fv(uniforms.u_toWorld, false, [
      view[0],
      view[4],
      view[8],
      view[1],
      view[5],
      view[9],
      view[2],
      view[6],
      view[10],
    ]);
    gl.uniform3fv(uniforms.u_zenith, sky.zenith);
    gl.uniform3fv(uniforms.u_horizon, sky.horizon);
    gl.uniform3fv(uniforms.u_ground, sky.ground);
    gl.uniform3fv(uniforms.u_disc, sky.disc);
    gl.uniform3fv(uniforms.u_discDirection, normalize(sky.discDirection));
    gl.uniform1f(uniforms.u_discSize, sky.discSize);
    gl.uniform1f(uniforms.u_stars, sky.stars);
    gl.depthMask(false);
    gl.bindVertexArray(null);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.depthMask(true);
  }

  private drawGlints(frame: Frame, now: number): void {
    const { gl } = this;
    const { uniforms } = this.skin;
    let active = false;

    for (const group of frame.groups) {
      let ready = false;
      for (const item of group.items) {
        const glint = item.glint;
        if (!glint) continue;
        if (!active) {
          active = true;
          gl.enable(gl.BLEND);
          gl.blendFuncSeparate(gl.SRC_COLOR, gl.ONE, gl.ZERO, gl.ONE);
          gl.depthMask(false);
        }
        if (!ready) {
          gl.uniformMatrix4fv(uniforms.u_bones, false, group.bones);
          ready = true;
        }
        this.bindItem(item, now);
        this.bindTexture(glint.texture, 1, now);
        gl.uniform4f(
          uniforms.u_glintShift,
          glint.shift[0],
          glint.shift[1],
          glint.scale,
          glint.strength,
        );
        gl.drawElements(
          gl.TRIANGLES,
          item.mesh.indices.length,
          gl.UNSIGNED_INT,
          0,
        );
      }
    }

    if (!active) return;
    gl.depthMask(true);
    gl.disable(gl.BLEND);
    gl.uniform4f(uniforms.u_glintShift, 0, 0, 0, 0);
  }

  private drawBlended(frame: Frame, now: number): void {
    const { gl } = this;
    const { uniforms } = this.skin;
    const eye = eyePosition(frame.camera);
    const queue: {
      group: DrawGroup;
      item: DrawItem;
      part: MeshPart;
      distance: number;
    }[] = [];

    for (const group of frame.groups) {
      for (const item of group.items) {
        if (!item.blended) continue;
        for (const part of item.mesh.parts) {
          const [x, y, z] = subtract(
            transformPoint(group.bones, part.bone * 16, part.center),
            eye,
          );
          queue.push({ group, item, part, distance: Math.hypot(x, y, z) });
        }
      }
    }
    if (queue.length === 0) return;

    queue.sort((a, b) => b.distance - a.distance);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.uniform1f(uniforms.u_solid, 0);

    let group: DrawGroup | null = null;
    let item: DrawItem | null = null;
    for (const entry of queue) {
      if (entry.group !== group) {
        group = entry.group;
        gl.uniformMatrix4fv(uniforms.u_bones, false, group.bones);
      }
      if (entry.item !== item) {
        item = entry.item;
        this.bindItem(item, now);
      }
      gl.drawElements(
        gl.TRIANGLES,
        entry.part.count,
        gl.UNSIGNED_INT,
        entry.part.start * 4,
      );
    }
    gl.disable(gl.BLEND);
  }

  private bindItem(item: DrawItem, now: number): void {
    const { gl } = this;
    const { uniforms } = this.skin;
    const { texture } = item;
    gl.bindVertexArray(this.meshHandle(item.mesh, now).array);
    this.bindTexture(texture, 0, now);
    gl.uniform2f(uniforms.u_textureSize, texture.width, texture.height);
    gl.uniform1f(uniforms.u_smooth, texture.smooth ? 1 : 0);
    gl.uniform1f(uniforms.u_lit, item.unlit ? 0 : 1);
    gl.uniform1f(uniforms.u_raise, item.raise ?? 0);
    gl.uniform1f(uniforms.u_opacity, item.opacity ?? 1);
  }

  private meshHandle(mesh: Mesh, now: number): MeshHandle {
    const known = this.meshes.get(mesh);
    if (known) {
      known.usedAt = now;
      return known;
    }

    const { gl } = this;
    const array = gl.createVertexArray();
    const vertices = gl.createBuffer();
    const indices = gl.createBuffer();
    gl.bindVertexArray(array);
    gl.bindBuffer(gl.ARRAY_BUFFER, vertices);
    gl.bufferData(gl.ARRAY_BUFFER, mesh.vertices, gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, indices);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, mesh.indices, gl.STATIC_DRAW);

    const attribute = (
      location: number,
      size: number,
      type: number,
      normalized: boolean,
      offset: number,
    ) => {
      gl.enableVertexAttribArray(location);
      gl.vertexAttribPointer(
        location,
        size,
        type,
        normalized,
        VERTEX_STRIDE,
        offset,
      );
    };
    attribute(0, 3, gl.FLOAT, false, 0);
    attribute(1, 2, gl.FLOAT, false, 12);
    attribute(2, 4, gl.UNSIGNED_SHORT, false, 20);
    attribute(3, 3, gl.BYTE, true, 28);
    attribute(4, 1, gl.UNSIGNED_BYTE, false, 31);
    attribute(5, 4, gl.UNSIGNED_BYTE, true, 32);

    const handle = { array, vertices, indices, usedAt: now };
    this.meshes.set(mesh, handle);

    return handle;
  }

  private bindTexture(texture: Texture, unit: number, now: number): void {
    const { gl } = this;
    let handle = this.textures.get(texture);
    gl.activeTexture(gl.TEXTURE0 + unit);

    if (handle && handle.version === texture.version) {
      handle.usedAt = now;
      gl.bindTexture(gl.TEXTURE_2D, handle.texture);
      return;
    }

    if (!handle) {
      handle = { texture: gl.createTexture(), version: -1, usedAt: now };
      this.textures.set(texture, handle);
      gl.bindTexture(gl.TEXTURE_2D, handle.texture);
      const wrap = texture.repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE;
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    } else {
      gl.bindTexture(gl.TEXTURE_2D, handle.texture);
    }

    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.RGBA8,
      texture.width,
      texture.height,
      0,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      texture.pixels,
    );
    handle.version = texture.version;
    handle.usedAt = now;
  }

  release(mesh: Mesh): void {
    const handle = this.meshes.get(mesh);
    if (!handle) return;
    const { gl } = this;
    gl.deleteVertexArray(handle.array);
    gl.deleteBuffer(handle.vertices);
    gl.deleteBuffer(handle.indices);
    this.meshes.delete(mesh);
  }

  private sweep(now: number): void {
    if (now - this.sweptAt < SWEEP_EVERY_MS) return;
    this.sweptAt = now;

    const { gl } = this;
    for (const [mesh, handle] of this.meshes) {
      if (now - handle.usedAt >= RESOURCE_IDLE_MS) this.release(mesh);
    }
    for (const [texture, handle] of this.textures) {
      if (now - handle.usedAt < RESOURCE_IDLE_MS) continue;
      gl.deleteTexture(handle.texture);
      this.textures.delete(texture);
    }
  }
}

export function identityBones(): Float32Array {
  const bones = new Float32Array(BONE_COUNT * 16);
  for (let bone = 0; bone < BONE_COUNT; bone += 1) {
    for (let axis = 0; axis < 4; axis += 1) bones[bone * 16 + axis * 5] = 1;
  }

  return bones;
}
