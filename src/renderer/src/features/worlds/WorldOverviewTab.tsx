import { useTranslation } from "react-i18next";
import { TriangleAlert } from "@/components/icons";
import { IWorld } from "@/types/World";
import { Version } from "@renderer/classes/Version";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { KeyValue, type KeyValueItem } from "@renderer/components/layout/KeyValue";
import { formatDate, formatRelative } from "@renderer/utilities/date";
import { formatBytes } from "@renderer/utilities/file";
import {
  formatSpawn,
  isWorldVersionMismatch,
  worldAgeDays,
} from "./worldFacts";
import { copyWithFeedback } from "@renderer/utilities/copyFeedback";
import { useRedact } from "@renderer/features/streamer/streamerMode";
import { formatNumber } from "@renderer/utilities/numbers";
import { advancementsLine, WorldAdvancementsState } from "./WorldAdvancements";

export function WorldOverviewTab({
  world,
  version,
  sizeBytes,
  locale,
  advancements,
  onOpenStats,
}: {
  world: IWorld;
  version: Version;
  sizeBytes: number | null;
  locale: string;
  advancements: WorldAdvancementsState;
  onOpenStats: () => void;
}) {
  const { t } = useTranslation();
  const redact = useRedact();
  const nf = (value: number) => formatNumber(value, locale);

  const sizeLabels = [
    t("sizes.0"),
    t("sizes.1"),
    t("sizes.2"),
    t("sizes.3"),
    t("sizes.4"),
  ];

  const days = worldAgeDays(world.worldAgeTicks);
  const spawn = formatSpawn(world.spawn);
  const instanceVersion = version.version.version?.id;
  const mismatch = isWorldVersionMismatch(world.versionName, instanceVersion);
  const seed = redact.value(world.seed);
  const progress = advancementsLine(advancements, locale, t);

  const items: KeyValueItem[] = [
    {
      id: "lastPlayed",
      label: t("worlds.lastPlayed"),
      value: world.lastPlayed
        ? formatRelative(new Date(world.lastPlayed))
        : t("worlds.neverPlayed"),
      hint: world.lastPlayed
        ? formatDate(new Date(world.lastPlayed))
        : undefined,
    },
    {
      id: "size",
      label: t("worlds.size"),
      value: sizeBytes === null ? "…" : formatBytes(sizeBytes, sizeLabels, 1),
    },
    ...(days !== null
      ? [{ id: "days", label: t("worlds.worldDays"), value: nf(days) }]
      : []),
    ...(spawn
      ? [{ id: "spawn", label: t("worlds.spawn"), value: spawn }]
      : []),
    {
      id: "seed",
      label: t("worlds.seed"),
      value: seed || t("worlds.noSeed"),
      hint: world.seed ? t("common.copy") : undefined,
      mono: Boolean(seed),
      onSelect: world.seed
        ? () => void copyWithFeedback(world.seed)
        : undefined,
    },
    {
      id: "folder",
      label: t("worlds.folder"),
      value: world.folderName,
      mono: true,
    },
    ...(progress
      ? [
          {
            id: "advancements",
            label: t("worldAdvancements.title"),
            value: progress,
            onSelect: onOpenStats,
          },
        ]
      : []),
  ];

  return (
    <div className="flex flex-col gap-3">
      {mismatch && (
        <Alert variant="warning">
          <TriangleAlert />
          <AlertDescription>
            {t("worlds.versionMismatch", {
              world: world.versionName,
              instance: instanceVersion,
            })}
          </AlertDescription>
        </Alert>
      )}

      <KeyValue items={items} className="max-w-xl" />
    </div>
  );
}
