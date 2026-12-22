import type { PixelImage } from "../skinTexture";
import { Animator, type Gaze, type Load } from "./animator";
import type { Vec3 } from "./math";
import {
  MeshBuilder,
  buildBoxes,
  buildFlatOuterLayer,
  buildInnerLayer,
  type Mesh,
} from "./mesh";
import { poseToMatrices, type Placement } from "./pose";
import type { DrawItem } from "./renderer";
import {
  BONE,
  BONE_COUNT,
  CAPE_BOX,
  LIMBS,
  WING_BOXES,
  type LimbName,
  type SkinModel,
} from "./rig";
import {
  createTexture,
  updateTexture,
  type PreparedSkin,
  type Texture,
} from "./texture";
import { releaseMesh } from "./stage";
import { buildVoxelLayer, type VoxelLayer } from "./voxels";

export type OuterStyle = "volume" | "flat" | "hidden";
export type BackEquipment = "cape" | "elytra";

export interface NameTagImage {
  image: PixelImage;
  width: number;
  height: number;
}

export interface Gear {
  items: DrawItem[];
  halfWidth: number;
  load: Load;
}

export const NO_GEAR: Gear = {
  items: [],
  halfWidth: 0,
  load: { right: false, left: false, chestplate: false },
};

const NAME_TAG_HEIGHT = 20;
const NAME_TAG_GAP = 3;
const GLINT_SPEED = 4;

const SHIFT_PROBES: { bone: number; point: Vec3 }[] = [
  { bone: BONE.head, point: [4, 8, 4] },
  { bone: BONE.head, point: [-4, 0, -4] },
  { bone: BONE.body, point: [4, 6, 2] },
  { bone: BONE.body, point: [-4, -6, -2] },
  { bone: BONE.rightArm, point: [-1, -10, 2] },
  { bone: BONE.rightArm, point: [-3, 2, -2] },
  { bone: BONE.leftArm, point: [1, -10, 2] },
  { bone: BONE.leftArm, point: [3, 2, -2] },
  { bone: BONE.rightLeg, point: [-2, -12, 2] },
  { bone: BONE.leftLeg, point: [2, -12, 2] },
  { bone: BONE.cape, point: [5, -16, 1] },
  { bone: BONE.cape, point: [-5, -16, 0] },
  { bone: BONE.leftWing, point: [-11, -21, 0] },
  { bone: BONE.rightWing, point: [11, -21, 0] },
];

export class Actor {
  readonly animator = new Animator();
  readonly bones = new Float32Array(BONE_COUNT * 16);
  readonly placement: Placement = { x: 0, y: 0, z: 0, yaw: 0 };
  followsGaze = true;
  facing = 0;
  private readonly drawn = new Float32Array(BONE_COUNT * 16);
  private skin: PreparedSkin | null = null;
  private skinTexture: Texture | null = null;
  private skinModel: SkinModel = "classic";
  private inner: Mesh | null = null;
  private flat: Mesh | null = null;
  private volume: VoxelLayer | null = null;
  private outer: OuterStyle = "volume";
  private capeTexture: Texture | null = null;
  private cape: Mesh | null = null;
  private elytra: Mesh | null = null;
  private back: BackEquipment = "cape";
  private tag: { mesh: Mesh; texture: Texture } | null = null;
  private limbs: readonly LimbName[] = LIMBS;
  private gear: Gear = NO_GEAR;
  private marks: DrawItem[] = [];
  private cachedItems: DrawItem[] | null = null;
  changed = true;

  get model(): SkinModel {
    return this.skinModel;
  }

  get hasSkin(): boolean {
    return this.skin !== null;
  }

  setSkin(skin: PreparedSkin | null, model: SkinModel): void {
    const sameShape =
      skin !== null &&
      this.skin?.scale === skin.scale &&
      this.skinModel === model;
    this.skin = skin;
    this.skinModel = model;
    for (const mesh of [this.volume?.opaque, this.volume?.translucent]) {
      if (mesh) releaseMesh(mesh);
    }
    this.volume = null;
    if (!sameShape) {
      this.inner = null;
      this.flat = null;
    }
    if (!skin) this.skinTexture = null;
    else if (this.skinTexture) updateTexture(this.skinTexture, skin.image);
    else this.skinTexture = createTexture(skin.image);
    this.touch();
  }

  setLimbs(limbs: readonly LimbName[]): void {
    if (this.limbs === limbs) return;
    this.limbs = limbs;
    this.inner = null;
    this.flat = null;
    this.volume = null;
    this.touch();
  }

  setOuterStyle(style: OuterStyle): void {
    if (this.outer === style) return;
    this.outer = style;
    this.touch();
  }

  setCape(cape: PreparedSkin | null): void {
    if (!cape) {
      if (!this.capeTexture) return;
      this.capeTexture = null;
      this.cape = null;
      this.elytra = null;
    } else {
      this.capeTexture = createTexture(cape.image);
      this.cape = buildBoxes([CAPE_BOX], { scale: cape.scale, sides: "both" });
      this.elytra = buildBoxes(WING_BOXES, {
        scale: cape.scale,
        sides: "both",
      });
    }
    this.touch();
  }

  setBackEquipment(back: BackEquipment): void {
    if (this.back === back) return;
    this.back = back;
    this.touch();
  }

  setGear(gear: Gear): void {
    if (this.gear === gear) return;
    this.gear = gear;
    this.animator.load = gear.load;
    this.touch();
  }

  setMarks(marks: DrawItem[]): void {
    if (marks.length === 0 && this.marks.length === 0) return;
    for (const { mesh } of this.marks) releaseMesh(mesh);
    this.marks = marks;
    this.touch();
  }

  get shimmers(): boolean {
    return this.gear.items.some((item) => item.glint);
  }

  scrollGlint(now: number): void {
    const x = -((now * GLINT_SPEED) % 110_000) / 110_000;
    const y = ((now * GLINT_SPEED) % 30_000) / 30_000;
    for (const { glint } of this.gear.items) {
      if (glint) glint.shift = [x, y];
    }
  }

  setNameTag(tag: NameTagImage | null): void {
    if (!tag) {
      if (!this.tag) return;
      this.tag = null;
      this.touch();
      return;
    }

    const builder = new MeshBuilder();
    const { width, height, image } = tag;
    builder.quad({
      bone: "nameTag",
      corners: [
        [-width / 2, height / 2, 0],
        [width / 2, height / 2, 0],
        [width / 2, -height / 2, 0],
        [-width / 2, -height / 2, 0],
      ],
      normal: [0, 0, 1],
      uv: [0, 0, image.width, image.height],
      bounds: { x0: 0, y0: 0, x1: image.width, y1: image.height },
    });
    const mesh = builder.build();
    this.tag = mesh && {
      mesh,
      texture: createTexture(image, { smooth: true }),
    };
    this.touch();
  }

  touch(): void {
    this.cachedItems = null;
    this.changed = true;
  }

  items(): DrawItem[] {
    this.cachedItems ??= this.collectItems();

    return this.cachedItems;
  }

  private collectItems(): DrawItem[] {
    const items: DrawItem[] = [];
    const { skin, skinTexture: texture } = this;

    if (skin && texture) {
      const { limbs } = this;
      this.inner ??= buildInnerLayer(this.skinModel, skin.scale, limbs);
      if (this.inner) items.push({ mesh: this.inner, texture });

      if (this.outer === "flat") {
        this.flat ??= buildFlatOuterLayer(this.skinModel, skin.scale, limbs);
        if (this.flat) items.push({ mesh: this.flat, texture, blended: true });
      }
      if (this.outer === "volume") {
        this.volume ??= buildVoxelLayer(
          skin.image,
          this.skinModel,
          skin.scale,
          limbs,
        );
        const { opaque, translucent } = this.volume;
        if (opaque) items.push({ mesh: opaque, texture });
        if (translucent) {
          items.push({ mesh: translucent, texture, blended: true });
        }
      }
    }

    const back = this.back === "cape" ? this.cape : this.elytra;
    if (back && this.capeTexture) {
      items.push({ mesh: back, texture: this.capeTexture, blended: true });
    }
    items.push(...this.gear.items, ...this.marks);
    if (this.tag) items.push({ ...this.tag, blended: true, unlit: true });

    return items;
  }

  update(seconds: number, spin: number, gaze: Gaze | null): void {
    this.animator.update(seconds, spin, this.followsGaze ? gaze : null);
    this.refreshBones();
  }

  refreshBones(): void {
    poseToMatrices(this.animator.pose, this.placement, this.bones);
  }

  faceNameTag(view: Float32Array): void {
    const at = BONE.nameTag * 16;
    const { bones, placement } = this;
    const root = BONE.root * 16;
    for (let axis = 0; axis < 3; axis += 1) {
      bones[at + axis] = view[axis * 4];
      bones[at + 4 + axis] = view[axis * 4 + 1];
      bones[at + 8 + axis] = view[axis * 4 + 2];
    }
    bones[at + 12] = placement.x;
    bones[at + 13] =
      placement.y +
      Math.max(
        NAME_TAG_HEIGHT + Math.min(0, bones[root + 13] - placement.y),
        this.headTop() - placement.y + NAME_TAG_GAP,
      );
    bones[at + 14] = placement.z;
  }

  private headTop(): number {
    const { bones } = this;
    const at = BONE.head * 16;

    return (
      bones[at + 13] +
      bones[at + 5] * 4 +
      (Math.abs(bones[at + 1]) +
        Math.abs(bones[at + 5]) +
        Math.abs(bones[at + 9])) *
        4
    );
  }

  shiftSinceDrawn(): number {
    let furthest = 0;
    const { bones, drawn } = this;
    for (const { bone, point } of SHIFT_PROBES) {
      const at = bone * 16;
      let squared = 0;
      for (let axis = 0; axis < 3; axis += 1) {
        const delta =
          (bones[at + axis] - drawn[at + axis]) * point[0] +
          (bones[at + 4 + axis] - drawn[at + 4 + axis]) * point[1] +
          (bones[at + 8 + axis] - drawn[at + 8 + axis]) * point[2] +
          bones[at + 12 + axis] -
          drawn[at + 12 + axis];
        squared += delta * delta;
      }
      furthest = Math.max(furthest, squared);
    }

    return Math.sqrt(furthest);
  }

  markDrawn(): void {
    this.drawn.set(this.bones);
    this.changed = false;
  }
}
