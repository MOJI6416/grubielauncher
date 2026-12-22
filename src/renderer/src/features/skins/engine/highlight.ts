import { createPixelImage } from "../skinTexture";
import type { Vec3 } from "./math";
import { buildBoxes } from "./mesh";
import type { DrawItem } from "./renderer";
import { inflateBox, limbBox, type LimbName, type SkinModel } from "./rig";
import { createTexture } from "./texture";

const LIFT = 0.8;
const OPACITY = 0.34;

export function limbHighlight(
  limb: LimbName,
  model: SkinModel,
  color: Vec3,
): DrawItem | null {
  const image = createPixelImage(64, 64);
  image.data.fill(255);
  const mesh = buildBoxes([inflateBox(limbBox(limb, model), LIFT)], {
    scale: 1,
    color: [...color, 255],
  });

  return (
    mesh && {
      mesh,
      texture: createTexture(image),
      blended: true,
      unlit: true,
      opacity: OPACITY,
      raise: 2,
    }
  );
}
