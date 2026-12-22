import { useEffect, useState } from "react";
import { ignoreFailure } from "@renderer/utilities/ignoreFailure";
import type { BackEquipment, OuterStyle } from "./engine/actor";
import { MotionThumbs } from "./engine/motionThumbs";
import { loadCape, loadSkin } from "./engine/skinSource";

export interface ThumbsLook {
  skinUrl?: string;
  capeUrl?: string;
  model?: "classic" | "slim" | "auto";
  outer: OuterStyle;
  back?: BackEquipment;
}

export function useMotionThumbs({
  skinUrl,
  capeUrl,
  model = "auto",
  outer,
  back = "cape",
}: ThumbsLook): MotionThumbs | null {
  const [thumbs, setThumbs] = useState<MotionThumbs | null>(null);

  useEffect(() => {
    if (!skinUrl) return;

    let opened: MotionThumbs;
    try {
      opened = new MotionThumbs(() => setThumbs(null));
    } catch {
      return;
    }
    setThumbs(opened);

    return () => {
      setThumbs(null);
      opened.dispose();
    };
  }, [skinUrl]);

  useEffect(() => {
    if (!thumbs || !skinUrl) return;

    let cancelled = false;
    Promise.all([
      loadSkin(skinUrl),
      capeUrl ? loadCape(capeUrl).catch(ignoreFailure) : null,
    ])
      .then(([loaded, cape]) => {
        if (cancelled) return;
        thumbs.setLook({
          skin: loaded.skin,
          model: model === "auto" ? loaded.model : model,
          cape: cape ?? null,
          outer,
          back,
        });
      })
      .catch(() => {
        if (!cancelled) setThumbs(null);
      });

    return () => {
      cancelled = true;
    };
  }, [thumbs, skinUrl, capeUrl, model, outer, back]);

  return thumbs;
}
