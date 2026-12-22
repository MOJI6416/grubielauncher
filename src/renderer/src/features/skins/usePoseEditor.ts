import { useEffect, useRef, useState } from "react";
import type { Actor } from "./engine/actor";
import { limbHighlight } from "./engine/highlight";
import type { PoseShape } from "./engine/poseShape";
import { PoseTool } from "./engine/poseTool";
import type { SkinViewer } from "./engine/viewer";
import { themeColor } from "./themeColor";

export function usePoseEditor({
  viewer,
  actor,
  shape,
  mirrored,
  onChange,
}: {
  viewer: SkinViewer | null;
  actor: Actor | null;
  shape: PoseShape | null;
  mirrored: boolean;
  onChange: (shape: PoseShape) => void;
}): void {
  const editing = shape !== null;
  const shapeRef = useRef(shape);
  const mirroredRef = useRef(mirrored);
  const onChangeRef = useRef(onChange);
  const [tool, setTool] = useState<PoseTool | null>(null);

  useEffect(() => {
    shapeRef.current = shape;
    mirroredRef.current = mirrored;
    onChangeRef.current = onChange;
    if (!tool) return;
    if (shape) tool.setShape(shape);
    tool.mirrored = mirrored;
  }, [shape, mirrored, onChange, tool]);

  useEffect(() => {
    if (!viewer || !actor || !editing || !shapeRef.current) return;

    const color = themeColor("--primary");
    const { canvas } = viewer;
    const next = new PoseTool({
      viewer,
      actor,
      shape: shapeRef.current,
      mirrored: mirroredRef.current,
      onChange: (changed) => onChangeRef.current(changed),
      onHover: (limb) => {
        const mark = limb && limbHighlight(limb, actor.model, color);
        actor.setMarks(mark ? [mark] : []);
        canvas.style.cursor = limb ? "grab" : "";
        viewer.invalidate();
      },
    });
    const leave = () => next.leave();
    viewer.tool = next;
    canvas.addEventListener("pointerleave", leave);
    setTool(next);

    return () => {
      canvas.removeEventListener("pointerleave", leave);
      next.leave();
      if (viewer.tool === next) viewer.tool = null;
      setTool(null);
    };
  }, [viewer, actor, editing]);
}
