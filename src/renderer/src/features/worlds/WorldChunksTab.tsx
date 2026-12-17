import { useCallback, useEffect, useRef, useState } from "react";
import { useAtomValue } from "jotai";
import { useTranslation } from "react-i18next";
import { Map as MapIcon } from "@/components/icons";
import { IWorld } from "@/types/World";
import {
  END_ID,
  IChunkDimension,
  NETHER_ID,
  OVERWORLD_ID,
} from "@/types/WorldChunks";
import { Button } from "@/components/ui/button";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@/components/ui/empty";
import { HelpHint } from "@renderer/components/layout/HelpHint";
import { KeyValue } from "@renderer/components/layout/KeyValue";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { Hint } from "@renderer/components/Hint";
import { formatBytes } from "@renderer/utilities/file";
import { formatNumber } from "@renderer/utilities/numbers";
import { selectedVersionAtom } from "@renderer/stores/atoms";
import { instanceKey } from "@renderer/features/instances/selectors";
import { navigate } from "@renderer/navigation/navigate";

const api = window.api;

const DIMENSION_LABELS: Record<string, string> = {
  [OVERWORLD_ID]: "overworld",
  [NETHER_ID]: "nether",
  [END_ID]: "end",
};

type Status = "loading" | "ready" | "error";

export function WorldChunksTab({
  world,
  locked,
  locale,
}: {
  world: IWorld;
  locked: boolean;
  lockReason?: string;
  locale: string;
  onChanged?: () => void;
}) {
  const { t } = useTranslation();
  const version = useAtomValue(selectedVersionAtom);
  const [dimensions, setDimensions] = useState<IChunkDimension[]>([]);
  const [status, setStatus] = useState<Status>("loading");

  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const load = useCallback(async () => {
    try {
      const list = await api.worldChunks.dimensions(world.path);
      if (!mounted.current) return;
      setDimensions(list ?? []);
      setStatus("ready");
    } catch (error) {
      console.error(error);
      if (!mounted.current) return;
      setStatus("error");
    }
  }, [world.path]);

  useEffect(() => {
    setStatus("loading");
    void load();
  }, [load]);

  const nf = (value: number) => formatNumber(value, locale);
  const sizeLabels = [
    t("sizes.0"),
    t("sizes.1"),
    t("sizes.2"),
    t("sizes.3"),
    t("sizes.4"),
  ];

  const totalRegions = dimensions.reduce(
    (sum, entry) => sum + entry.regionCount,
    0,
  );

  const dimensionLabel = (id: string) => {
    const key = DIMENSION_LABELS[id];
    if (key) return t(`worldChunks.dimensions.${key}`);
    return id.startsWith("legacy:")
      ? id.slice("legacy:".length).toUpperCase()
      : id;
  };

  if (status === "loading") {
    return (
      <div aria-busy className="flex h-full min-h-0 flex-col gap-3">
        <div className="flex shrink-0 items-center gap-2">
          <Skeleton className="h-8 w-40 shrink-0 rounded-lg" />
          <HelpHint content={t("worldChunks.tabHint")} />
        </div>
        <div className="flex min-w-0 flex-col">
          {["w-20", "w-16", "w-24"].map((width) => (
            <div key={width} className="flex h-8 min-w-0 items-center gap-4">
              <Skeleton className={cn("h-3 shrink-0 rounded", width)} />
              <span className="flex min-w-0 flex-1 justify-end">
                <Skeleton className="h-3 w-36 rounded" />
              </span>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (status === "error") {
    return (
      <Empty className="h-full">
        <EmptyHeader>
          <EmptyTitle>{t("worldChunks.loadError")}</EmptyTitle>
          <EmptyDescription>{t("worldChunks.loadErrorHint")}</EmptyDescription>
        </EmptyHeader>
        <Button variant="outline" size="sm" onClick={() => void load()}>
          {t("common.retry")}
        </Button>
      </Empty>
    );
  }

  const openEditor = () => {
    if (!version) return;
    navigate({
      name: "chunks",
      id: instanceKey(version),
      world: world.folderName,
    });
  };

  return (
    <div className="flex h-full min-h-0 flex-col gap-3">
      <div className="flex shrink-0 items-center gap-2">
        <Hint content={locked ? t("worldChunks.openReadOnly") : undefined}>
          <Button
            variant="outline"
            size="sm"
            className="shrink-0"
            disabled={totalRegions === 0}
            onClick={openEditor}
          >
            <MapIcon />
            {t("worldChunks.open")}
          </Button>
        </Hint>
        <HelpHint content={t("worldChunks.tabHint")} />
      </div>

      {totalRegions === 0 ? (
        <Empty className="flex-1">
          <EmptyHeader>
            <EmptyTitle>{t("worldChunks.noRegions")}</EmptyTitle>
            <EmptyDescription>
              {t("worldChunks.noRegionsHint")}
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <KeyValue
          items={dimensions.map((entry) => ({
            id: entry.id,
            label: dimensionLabel(entry.id),
            value: t("worldChunks.dimensionFacts", {
              chunks: nf(entry.chunkCount),
              size: formatBytes(entry.sizeBytes, sizeLabels, 1),
            }),
          }))}
        />
      )}
    </div>
  );
}
