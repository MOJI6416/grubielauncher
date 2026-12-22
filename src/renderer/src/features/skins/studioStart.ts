import type { BackEquipment } from "./engine/actor";
import type { Motion } from "./motion";

export interface StudioLook {
  skinUrl: string;
  capeUrl?: string;
  model?: "classic" | "slim" | "auto";
  backEquipment: BackEquipment;
}

export interface StudioStart {
  look: StudioLook;
  name: string;
  motion: Motion;
  yaw: number;
  pitch: number;
}
