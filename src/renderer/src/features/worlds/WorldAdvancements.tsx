import { useEffect, useMemo, useState } from "react";
import { useAtomValue } from "jotai";
import { useTranslation } from "react-i18next";
import type { TFunction } from "i18next";
import { IWorld, IWorldAdvancementGroup, IWorldAdvancements } from "@/types/World";
import { ILocalProject } from "@/types/ModManager";
import { Trophy } from "@/components/icons";
import { Hint } from "@renderer/components/Hint";
import { WorldSubSection } from "./WorldSubSection";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { accountAtom } from "@renderer/stores/atoms";
import { ignoreFailure } from "@renderer/utilities/ignoreFailure";
import { formatNumber } from "@renderer/utilities/numbers";
import { useLatestRef } from "@renderer/utilities/useLatestRef";

const api = window.api;

export type WorldAdvancementsState =
  | { status: "loading" }
  | { status: "ready"; data: IWorldAdvancements | null };

export function useWorldAdvancements(
  world: IWorld,
  gameVersion: string | undefined,
): WorldAdvancementsState {
  const account = useAtomValue(accountAtom);
  const [state, setState] = useState<WorldAdvancementsState>({
    status: "loading",
  });
  const disabled = useLatestRef(world.disabledDatapacks);
  const datapackKey = [
    ...world.datapacks,
    "|",
    ...(world.disabledDatapacks ?? []),
  ].join("\u0000");

  useEffect(() => {
    let cancelled = false;
    setState({ status: "loading" });

    if (!account) {
      setState({ status: "ready", data: null });
      return;
    }

    void api.worlds
      .advancements(world.path, account, gameVersion, disabled.current)
      .catch(ignoreFailure)
      .then((data) => {
        if (!cancelled) setState({ status: "ready", data: data ?? null });
      });

    return () => {
      cancelled = true;
    };
  }, [account, world.path, gameVersion, datapackKey, disabled]);

  return state;
}

function prettify(namespace: string): string {
  const words = namespace.replace(/[_-]+/g, " ").trim();
  return words ? words[0].toUpperCase() + words.slice(1) : namespace;
}

export function useGroupTitle(mods: ILocalProject[] | undefined) {
  const byFile = useMemo(() => {
    const map = new Map<string, string>();
    for (const mod of mods ?? []) {
      for (const file of mod.version?.files ?? []) {
        if (file.filename) map.set(file.filename.toLowerCase(), mod.title);
      }
    }
    return map;
  }, [mods]);

  return (group: IWorldAdvancementGroup) => {
    if (group.source === "game") return "Minecraft";
    if (group.source === "mod" && group.file) {
      return byFile.get(group.file.toLowerCase()) ?? prettify(group.namespace);
    }
    return group.file?.replace(/\.zip$/i, "") ?? prettify(group.namespace);
  };
}

function percent(done: number, total: number): number {
  return total > 0 ? Math.floor((done / total) * 100) : 0;
}

function Bar({ done, total }: { done: number; total: number }) {
  return (
    <span className="block h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-surface-3">
      <span
        className="block h-full rounded-full bg-success"
        style={{ width: `${total > 0 ? Math.max(done > 0 ? 3 : 0, (done / total) * 100) : 0}%` }}
      />
    </span>
  );
}

export function advancementsLine(
  state: WorldAdvancementsState,
  locale: string,
  t: TFunction,
): string | null {
  if (state.status !== "ready" || !state.data) return null;
  const data = state.data;
  if (!data.hasProgress) return t("worldAdvancements.notStarted");
  return t("worldAdvancements.progress", {
    done: formatNumber(data.done, locale),
    total: formatNumber(data.total, locale),
    percent: percent(data.done, data.total),
  });
}

export function AdvancementsBreakdown({
  state,
  mods,
  locale,
}: {
  state: WorldAdvancementsState;
  mods: ILocalProject[] | undefined;
  locale: string;
}) {
  const { t } = useTranslation();
  const titleOf = useGroupTitle(mods);

  if (state.status === "loading") {
    return (
      <WorldSubSection
        title={t("worldAdvancements.title")}
        icon={Trophy}
        className="shrink-0"
        action={<Skeleton className="h-2.5 w-24 rounded" />}
      >
        {["w-24", "w-32"].map((width) => (
          <div key={width} className="flex h-5 min-w-0 items-center gap-3">
            <span className="flex w-40 shrink-0 items-center">
              <Skeleton className={cn("h-3 rounded", width)} />
            </span>
            <Skeleton className="h-1.5 min-w-0 flex-1 rounded-full" />
            <span className="flex w-20 shrink-0 justify-end">
              <Skeleton className="h-2.5 w-14 rounded" />
            </span>
          </div>
        ))}
      </WorldSubSection>
    );
  }

  const data = state.data;
  if (!data) return null;

  const nf = (value: number) => formatNumber(value, locale);

  return (
    <WorldSubSection
      title={t("worldAdvancements.title")}
      icon={Trophy}
      className="shrink-0"
      action={
        <span className="text-xs whitespace-nowrap text-muted-foreground tabular-nums">
          {advancementsLine(state, locale, t)}
        </span>
      }
    >
      {data.groups.map((group) => {
        const title = titleOf(group);
        return (
          <div
            key={`${group.source}:${group.namespace}`}
            className="flex min-w-0 items-center gap-3"
          >
            <Hint content={title} variant="text" truncatedOnly>
              <span className="w-40 shrink-0 truncate text-body">{title}</span>
            </Hint>
            <Bar done={group.done} total={group.total} />
            <span className="w-20 shrink-0 text-right text-xs whitespace-nowrap text-muted-foreground tabular-nums">
              {nf(group.done)} / {nf(group.total)}
            </span>
          </div>
        );
      })}
    </WorldSubSection>
  );
}
