import { useEffect, useState } from "react";
import type { Actor } from "./engine/actor";
import type { SkinViewer } from "./engine/viewer";
import { useActorLook, type ActorLook } from "./useActorLook";

export function StageActor({
  viewer,
  look,
  x,
  z = 0,
  facing = 0,
  onActor,
}: {
  viewer: SkinViewer;
  look: ActorLook;
  x: number;
  z?: number;
  facing?: number;
  onActor?: (actor: Actor | null) => void;
}) {
  const [actor, setActor] = useState<Actor | null>(null);

  useEffect(() => {
    const added = viewer.addActor();
    setActor(added);
    onActor?.(added);

    return () => {
      viewer.removeActor(added);
      onActor?.(null);
    };
  }, [viewer, onActor]);

  useEffect(() => {
    if (actor) viewer.placeActor(actor, x, z);
  }, [viewer, actor, x, z]);

  useEffect(() => {
    if (actor && facing !== actor.facing) viewer.setFacing(facing, actor);
  }, [viewer, actor, facing]);

  useActorLook(viewer, actor, look);

  return null;
}
