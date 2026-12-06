import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { IWorld } from "@/types/World";
import { ILocalProject } from "@/types/ModManager";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@/components/ui/empty";
import { Pickaxe, Swords, type IconComponent } from "@/components/icons";
import { Hint } from "@renderer/components/Hint";
import { KeyValue } from "@renderer/components/layout/KeyValue";
import { Panel } from "@renderer/components/layout/Panel";
import { StatGroup } from "@renderer/components/layout/StatGroup";
import { worldDisplayStats } from "@renderer/utilities/worldStats";
import { formatDuration } from "@renderer/utilities/duration";
import { formatNumber } from "@renderer/utilities/numbers";
import {
  AdvancementsBreakdown,
  WorldAdvancementsState,
} from "./WorldAdvancements";

export function WorldStatsTab({
  world,
  locale,
  advancements,
  mods,
}: {
  world: IWorld;
  locale: string;
  advancements: WorldAdvancementsState;
  mods: ILocalProject[] | undefined;
}) {
  const { t } = useTranslation();
  const stats = useMemo(
    () => worldDisplayStats(world.statistics),
    [world.statistics],
  );

  const breakdown = (
    <AdvancementsBreakdown state={advancements} mods={mods} locale={locale} />
  );

  if (!stats.hasData) {
    return (
      <div className="flex flex-col gap-3">
        <Empty className="p-6">
          <EmptyHeader>
            <EmptyTitle>{t("worldStats.noData")}</EmptyTitle>
            <EmptyDescription>{t("worldStats.noDataHint")}</EmptyDescription>
          </EmptyHeader>
        </Empty>
        {breakdown}
      </div>
    );
  }

  const nf = (value: number) => formatNumber(value, locale);
  const km = Math.round(stats.distanceCm / 1000) / 100;

  const more = [
    { label: t("versionStatistics.blocksMined"), value: stats.blocksMined },
    { label: t("versionStatistics.jumps"), value: stats.jumps },
    { label: t("worldStats.itemsCrafted"), value: stats.itemsCrafted },
    { label: t("worldStats.timesSlept"), value: stats.timesSlept },
    { label: t("worldStats.playerKills"), value: stats.playerKills },
    { label: t("worldStats.damageDealt"), value: stats.damageDealt },
    { label: t("worldStats.damageTaken"), value: stats.damageTaken },
  ]
    .filter((entry) => entry.value > 0)
    .map((entry) => ({ label: entry.label, value: nf(entry.value) }));

  return (
    <div className="flex flex-col gap-4">
      <StatGroup
        items={[
          {
            id: "time",
            label: t("worlds.playTime"),
            value: formatDuration(Math.floor(stats.playTimeTicks / 20)),
          },
          {
            id: "deaths",
            label: t("versionStatistics.deaths"),
            value: nf(stats.deaths),
          },
          {
            id: "kills",
            label: t("versionStatistics.mobKills"),
            value: nf(stats.mobKills),
          },
          {
            id: "distance",
            label: t("versionStatistics.distance"),
            value: `${nf(km)} ${t("versionStatistics.km")}`,
          },
        ]}
      />

      {more.length > 0 && (
        <KeyValue
          items={more}
          className="grid grid-cols-2 gap-x-8 [&>*]:min-w-0"
        />
      )}

      <div className="grid gap-x-8 gap-y-3 lg:grid-cols-2">
        <TopList
          title={t("worldStats.topMined")}
          icon={Pickaxe}
          entries={stats.topMined}
          format={nf}
        />
        <TopList
          title={t("worldStats.topKilled")}
          icon={Swords}
          entries={stats.topKilled}
          format={nf}
        />
      </div>

      {breakdown}
    </div>
  );
}

function TopList({
  title,
  icon,
  entries,
  format,
}: {
  title: string;
  icon: IconComponent;
  entries: { name: string; count: number }[];
  format: (value: number) => string;
}) {
  const { t } = useTranslation();
  const max = entries[0]?.count ?? 0;

  return (
    <Panel
      title={title}
      icon={icon}
      className="bg-transparent"
      headerClassName="px-0"
      bodyClassName="flex flex-col gap-2"
    >
      {entries.length === 0 ? (
        <p className="text-body text-muted-foreground">
          {t("worldStats.topEmpty")}
        </p>
      ) : (
        entries.map((entry) => (
          <div key={entry.name} className="flex min-w-0 items-center gap-3">
            <Hint content={entry.name} variant="text" truncatedOnly>
              <span className="min-w-0 flex-1 truncate text-body">
                {entry.name}
              </span>
            </Hint>
            <span className="h-1.5 w-20 shrink-0 overflow-hidden rounded-full bg-surface-3">
              <span
                className="block h-full rounded-full bg-muted-foreground/60"
                style={{
                  width: `${max > 0 ? Math.max(6, (entry.count / max) * 100) : 0}%`,
                }}
              />
            </span>
            <span className="w-14 shrink-0 text-right text-xs whitespace-nowrap text-muted-foreground tabular-nums">
              {format(entry.count)}
            </span>
          </div>
        ))
      )}
    </Panel>
  );
}
