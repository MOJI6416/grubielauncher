import { useEffect, useRef } from "react";
import { useReducedMotionPreference } from "@/lib/motionPreference";
import {
  NO_GEAR,
  type Actor,
  type BackEquipment,
  type Gear,
  type OuterStyle,
} from "./engine/actor";
import type { ClipName } from "./engine/clips";
import { drawNameTag } from "./engine/nameTag";
import type { Pose } from "./engine/pose";
import { loadCape, loadSkin } from "./engine/skinSource";
import type { SkinViewer } from "./engine/viewer";
import { ignoreFailure } from "@renderer/utilities/ignoreFailure";

export interface ActorLook {
  skinUrl?: string;
  capeUrl?: string;
  model?: "classic" | "slim" | "auto";
  outerLayer?: OuterStyle;
  backEquipment?: BackEquipment;
  animation?: ClipName;
  pose?: Pose | null;
  instantPose?: boolean;
  nameTag?: string | null;
  nameTagWidth?: number;
  gear?: Gear;
}

export interface ActorEvents {
  onSkinShown?: () => void;
  onTextureError?: (kind: "skin" | "cape") => void;
}

export function useActorLook(
  viewer: SkinViewer | null,
  actor: Actor | null,
  look: ActorLook,
  { onSkinShown, onTextureError }: ActorEvents = {},
): void {
  const {
    skinUrl,
    capeUrl,
    model = "auto",
    outerLayer = "volume",
    backEquipment = "cape",
    animation = "none",
    pose = null,
    instantPose = false,
    nameTag = null,
    nameTagWidth,
    gear = NO_GEAR,
  } = look;
  const reducedMotion = useReducedMotionPreference();
  const onSkinShownRef = useRef(onSkinShown);
  const onTextureErrorRef = useRef(onTextureError);

  useEffect(() => {
    onSkinShownRef.current = onSkinShown;
    onTextureErrorRef.current = onTextureError;
  });

  useEffect(() => {
    if (!viewer || !actor) return;
    if (!skinUrl) {
      actor.setSkin(null, "classic");
      viewer.invalidate();
      return;
    }

    let cancelled = false;
    loadSkin(skinUrl)
      .then((loaded) => {
        if (cancelled || viewer.isDisposed) return;
        actor.setSkin(loaded.skin, model === "auto" ? loaded.model : model);
        viewer.whenDrawn(() => {
          if (!cancelled) onSkinShownRef.current?.();
        });
      })
      .catch(() => {
        if (cancelled || viewer.isDisposed) return;
        actor.setSkin(null, "classic");
        viewer.invalidate();
        onTextureErrorRef.current?.("skin");
      });

    return () => {
      cancelled = true;
    };
  }, [viewer, actor, skinUrl, model]);

  useEffect(() => {
    if (!viewer || !actor) return;
    if (!capeUrl) {
      actor.setCape(null);
      viewer.invalidate();
      return;
    }

    let cancelled = false;
    loadCape(capeUrl)
      .then((cape) => {
        if (cancelled || viewer.isDisposed) return;
        actor.setCape(cape);
        viewer.invalidate();
      })
      .catch(() => {
        if (cancelled || viewer.isDisposed) return;
        actor.setCape(null);
        viewer.invalidate();
        onTextureErrorRef.current?.("cape");
      });

    return () => {
      cancelled = true;
    };
  }, [viewer, actor, capeUrl]);

  useEffect(() => {
    if (!viewer || !actor) return;
    actor.setOuterStyle(outerLayer);
    actor.setBackEquipment(backEquipment);
    actor.setGear(gear);
    viewer.invalidate();
  }, [viewer, actor, outerLayer, backEquipment, gear]);

  useEffect(() => {
    if (!viewer || !actor) return;
    actor.animator.lively = !reducedMotion;
    if (pose) actor.animator.hold(pose, !instantPose);
    else {
      actor.animator.play(animation);
      actor.animator.hold(null);
    }
    viewer.invalidate();
  }, [viewer, actor, animation, pose, instantPose, reducedMotion]);

  useEffect(() => {
    if (!viewer || !actor) return;
    if (!nameTag) {
      actor.setNameTag(null);
      viewer.invalidate();
      return;
    }

    let cancelled = false;
    drawNameTag(nameTag, nameTagWidth)
      .then((tag) => {
        if (cancelled || viewer.isDisposed) return;
        actor.setNameTag(tag);
        viewer.invalidate();
      })
      .catch(ignoreFailure);

    return () => {
      cancelled = true;
    };
  }, [viewer, actor, nameTag, nameTagWidth]);
}
