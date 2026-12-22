import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useAtomValue, useSetAtom } from "jotai";
import {
  Check,
  FlipHorizontal,
  RotateCcw,
  Save,
  Trash2,
} from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import { Hint } from "@renderer/components/Hint";
import { toast } from "@renderer/utilities/toast";
import {
  MAX_POSE_NAME,
  MAX_SAVED_POSES,
  poseName,
  restShape,
  type PoseShape,
} from "./engine/poseShape";
import {
  deletePoseAtom,
  savePoseAtom,
  savedPosesAtom,
  type Motion,
} from "./motion";

export function PoseBar({
  shape,
  mirrored,
  onMirroredChange,
  onChange,
  onDone,
}: {
  shape: PoseShape;
  mirrored: boolean;
  onMirroredChange: (mirrored: boolean) => void;
  onChange: (motion: Motion) => void;
  onDone: () => void;
}) {
  const { t } = useTranslation();
  const saved = useAtomValue(savedPosesAtom);
  const savePose = useSetAtom(savePoseAtom);
  const deletePose = useSetAtom(deletePoseAtom);
  const [isSaveOpen, setSaveOpen] = useState(false);
  const [name, setName] = useState("");

  const save = () => {
    if (!poseName(name)) return;
    const pose = savePose(name, shape);
    if (!pose) {
      toast.error(t("skin3d.pose.saveFailed"), {
        description:
          saved.length >= MAX_SAVED_POSES
            ? t("skin3d.pose.tooMany", { count: MAX_SAVED_POSES })
            : undefined,
      });
      return;
    }

    toast.success(t("skin3d.pose.saved"), { subject: pose.name });
    setSaveOpen(false);
    setName("");
    onChange({ kind: "saved", id: pose.id, shape: pose.shape });
  };

  return (
    <div className="flex shrink-0 items-center justify-center gap-0.5 px-1.5 py-1">
      <Hint content={t("skin3d.pose.mirror")}>
        <Button
          size="icon-sm"
          variant="ghost"
          aria-pressed={mirrored}
          aria-label={t("skin3d.pose.mirror")}
          className={cn(mirrored && "bg-surface-3 text-foreground")}
          onClick={() => onMirroredChange(!mirrored)}
        >
          <FlipHorizontal />
        </Button>
      </Hint>

      <Hint content={t("skin3d.pose.reset")}>
        <Button
          size="icon-sm"
          variant="ghost"
          aria-label={t("skin3d.pose.reset")}
          onClick={() => onChange({ kind: "own", shape: restShape() })}
        >
          <RotateCcw />
        </Button>
      </Hint>

      <Popover open={isSaveOpen} onOpenChange={setSaveOpen}>
        <Hint content={t("skin3d.pose.save")}>
          <PopoverTrigger asChild>
            <Button
              size="icon-sm"
              variant="ghost"
              aria-label={t("skin3d.pose.save")}
            >
              <Save />
            </Button>
          </PopoverTrigger>
        </Hint>
        <PopoverContent align="center" side="top" className="w-64 p-3">
          <form
            className="flex gap-1.5"
            onSubmit={(event) => {
              event.preventDefault();
              save();
            }}
          >
            <Input
              autoFocus
              value={name}
              maxLength={MAX_POSE_NAME}
              placeholder={t("skin3d.pose.name")}
              aria-label={t("skin3d.pose.name")}
              className="h-8 min-w-0 flex-1"
              onChange={(event) => setName(event.target.value)}
            />
            <Button type="submit" size="sm" disabled={!poseName(name)}>
              {t("common.save")}
            </Button>
          </form>

          {saved.length > 0 ? (
            <ul className="mt-2 grid max-h-44 gap-0.5 overflow-y-auto">
              {saved.map((pose) => (
                <li key={pose.id} className="flex items-center gap-1 text-sm">
                  <button
                    type="button"
                    className="min-w-0 flex-1 truncate rounded-lg px-2 py-1 text-left transition-colors hover:bg-row-hover"
                    onClick={() => setName(pose.name)}
                  >
                    {pose.name}
                  </button>
                  <Hint content={t("common.delete")}>
                    <Button
                      size="icon-xs"
                      variant="ghost"
                      aria-label={t("skin3d.pose.delete", { name: pose.name })}
                      onClick={() => deletePose(pose.id)}
                    >
                      <Trash2 />
                    </Button>
                  </Hint>
                </li>
              ))}
            </ul>
          ) : null}
        </PopoverContent>
      </Popover>

      <Button size="sm" variant="outline" className="ml-1" onClick={onDone}>
        <Check />
        {t("skin3d.pose.done")}
      </Button>
    </div>
  );
}
