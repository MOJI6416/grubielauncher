import { useMemo } from "react";
import { atom } from "jotai";
import type { ClipName } from "./engine/clips";
import {
  MAX_SAVED_POSES,
  parsePoses,
  poseName,
  serializePoses,
  shapeToPose,
  type PosePreset,
  type PoseShape,
  type SavedPose,
} from "./engine/poseShape";
import { readStored, writeStored } from "./stageSettings";
import type { ActorLook } from "./useActorLook";

const POSES_KEY = "skins:poses";

export type Motion =
  | { kind: "clip"; clip: ClipName }
  | { kind: "preset"; preset: PosePreset; shape: PoseShape }
  | { kind: "saved"; id: string; shape: PoseShape }
  | { kind: "own"; shape: PoseShape };

export const IDLE_MOTION: Motion = { kind: "clip", clip: "idle" };

export function motionKey(motion: Motion): string {
  switch (motion.kind) {
    case "clip":
      return `clip:${motion.clip}`;
    case "preset":
      return `preset:${motion.preset}`;
    case "saved":
      return `saved:${motion.id}`;
    default:
      return "own";
  }
}

export function useMotionLook(
  motion: Motion,
): Pick<ActorLook, "animation" | "pose"> {
  return useMemo(
    () =>
      motion.kind === "clip"
        ? { animation: motion.clip, pose: null }
        : { animation: "none", pose: shapeToPose(motion.shape) },
    [motion],
  );
}

const posesAtom = atom(parsePoses(readStored(POSES_KEY)));

export const savedPosesAtom = atom((get) => get(posesAtom));

export function withSavedPose(
  poses: SavedPose[],
  pose: SavedPose,
): SavedPose[] | null {
  const name = poseName(pose.name);
  if (!name) return null;
  const same = poses.find(
    (known) => known.name.toLowerCase() === name.toLowerCase(),
  );
  if (same) {
    return poses.map((known) =>
      known === same ? { ...same, name, shape: pose.shape } : known,
    );
  }

  return poses.length >= MAX_SAVED_POSES ? null : [...poses, { ...pose, name }];
}

export const savePoseAtom = atom(
  null,
  (get, set, name: string, shape: PoseShape): SavedPose | null => {
    const next = withSavedPose(get(posesAtom), {
      id: crypto.randomUUID(),
      name,
      shape,
    });
    if (!next || !writeStored(POSES_KEY, serializePoses(next))) return null;
    set(posesAtom, next);

    return (
      next.find(
        (pose) => pose.name.toLowerCase() === poseName(name).toLowerCase(),
      ) ?? null
    );
  },
);

export const deletePoseAtom = atom(null, (get, set, id: string) => {
  const next = get(posesAtom).filter((pose) => pose.id !== id);
  set(posesAtom, next);
  writeStored(POSES_KEY, serializePoses(next));
});
