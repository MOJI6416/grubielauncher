import { useEffect } from "react";
import { useLatestRef } from "./useLatestRef";

export function useDragEnd(active: boolean, onEnd: () => void) {
  const end = useLatestRef(onEnd);

  useEffect(() => {
    if (!active) return;

    const finish = () => end.current();
    const finishWhenReleased = (event: PointerEvent) => {
      if (event.buttons === 0) finish();
    };

    document.addEventListener("dragend", finish);
    document.addEventListener("drop", finish);
    document.addEventListener("pointerdown", finish, true);
    document.addEventListener("pointermove", finishWhenReleased, true);
    return () => {
      document.removeEventListener("dragend", finish);
      document.removeEventListener("drop", finish);
      document.removeEventListener("pointerdown", finish, true);
      document.removeEventListener("pointermove", finishWhenReleased, true);
    };
  }, [active, end]);
}
