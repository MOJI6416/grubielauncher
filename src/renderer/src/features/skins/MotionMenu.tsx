import { useTranslation } from "react-i18next";
import { useAtomValue } from "jotai";
import { Hand } from "@/components/icons";
import {
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import { CLIPS } from "./engine/clips";
import { POSE_PRESETS, presetShape } from "./engine/poseShape";
import { motionKey, savedPosesAtom, type Motion } from "./motion";

export function MotionMenuItems({
  motion,
  onChange,
  onOwnPose,
}: {
  motion: Motion;
  onChange: (motion: Motion) => void;
  onOwnPose?: () => void;
}) {
  const { t } = useTranslation();
  const saved = useAtomValue(savedPosesAtom);

  const choose = (key: string) => {
    const [kind, ...rest] = key.split(":");
    const id = rest.join(":");
    if (kind === "clip") {
      const clip = CLIPS.find((name) => name === id);
      if (clip) onChange({ kind: "clip", clip });
      return;
    }
    if (kind === "preset") {
      const preset = POSE_PRESETS.find((name) => name === id);
      if (preset) onChange({ kind, preset, shape: presetShape(preset) });
      return;
    }
    const pose = saved.find((entry) => entry.id === id);
    if (pose) onChange({ kind: "saved", id, shape: pose.shape });
  };

  return (
    <>
      <DropdownMenuRadioGroup value={motionKey(motion)} onValueChange={choose}>
        <DropdownMenuLabel>{t("skin3d.motion.moves")}</DropdownMenuLabel>
        {CLIPS.map((clip) => (
          <DropdownMenuRadioItem key={clip} value={`clip:${clip}`}>
            {t(`skinStage.animations.${clip}`)}
          </DropdownMenuRadioItem>
        ))}
        <DropdownMenuSeparator />
        <DropdownMenuLabel>{t("skin3d.motion.poses")}</DropdownMenuLabel>
        {POSE_PRESETS.map((preset) => (
          <DropdownMenuRadioItem key={preset} value={`preset:${preset}`}>
            {t(`skin3d.poses.${preset}`)}
          </DropdownMenuRadioItem>
        ))}
        {saved.length > 0 ? (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuLabel>{t("skin3d.motion.saved")}</DropdownMenuLabel>
            {saved.map((pose) => (
              <DropdownMenuRadioItem key={pose.id} value={`saved:${pose.id}`}>
                <span className="max-w-48 truncate">{pose.name}</span>
              </DropdownMenuRadioItem>
            ))}
          </>
        ) : null}
      </DropdownMenuRadioGroup>
      {onOwnPose ? (
        <>
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={onOwnPose}>
            <Hand />
            {t("skin3d.motion.own")}
          </DropdownMenuItem>
        </>
      ) : null}
    </>
  );
}
