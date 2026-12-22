import { useTranslation } from "react-i18next";
import {
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import type { DayTime } from "./engine/scenes";
import { GameMissing } from "./GearPicker";
import { DAY_TIMES, SCENE_CHOICES, type SceneChoice } from "./stageSettings";
import type { GameAssetsState } from "./useGameAssets";

export function SceneMenuItems({
  state,
  scene,
  time,
  onChange,
}: {
  state: GameAssetsState;
  scene: SceneChoice;
  time: DayTime;
  onChange: (patch: { scene?: SceneChoice; time?: DayTime }) => void;
}) {
  const { t } = useTranslation();

  if (state.status === "missing") {
    return (
      <div className="max-w-64 p-2">
        <GameMissing />
      </div>
    );
  }

  return (
    <>
      <DropdownMenuRadioGroup
        value={scene}
        onValueChange={(value) => onChange({ scene: value as SceneChoice })}
      >
        {SCENE_CHOICES.map((value) => (
          <DropdownMenuRadioItem key={value} value={value}>
            {t(`skin3d.scenes.${value}`)}
          </DropdownMenuRadioItem>
        ))}
      </DropdownMenuRadioGroup>
      <DropdownMenuSeparator />
      <DropdownMenuRadioGroup
        value={time}
        onValueChange={(value) => onChange({ time: value as DayTime })}
      >
        <DropdownMenuLabel>{t("skin3d.time")}</DropdownMenuLabel>
        {DAY_TIMES.map((value) => (
          <DropdownMenuRadioItem
            key={value}
            value={value}
            disabled={scene !== "grass"}
          >
            {t(`skin3d.times.${value}`)}
          </DropdownMenuRadioItem>
        ))}
      </DropdownMenuRadioGroup>
    </>
  );
}
