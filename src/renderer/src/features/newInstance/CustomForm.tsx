import { Dispatch, type ReactNode, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { RotateCw, Search } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { VirtualizedSelect } from "@/components/ui/virtualized-select";
import type { Loader } from "@/types/Loader";
import { LoaderIcon, LoaderPicker, getLoaderInfo } from "@renderer/components/Loaders";
import { ModSetPicker } from "@renderer/features/modSets/ModSetPicker";
import { useModSets } from "@renderer/features/modSets/modSetsStore";
import {
  OptiFineCreateRow,
  useNewInstancePreset,
} from "@renderer/features/optifine/OptiFineCreateRow";
import { VersionGrid } from "./VersionGrid";
import {
  countVersionKinds,
  filterVersionEntries,
  toVersionEntries,
  type VersionKind,
} from "./versionCatalog";
import type { NewInstanceAction, NewInstanceState } from "./state";
import type { VersionCatalogState } from "./useVersionCatalog";

const ALL_KINDS: VersionKind[] = ["release", "snapshot", "old"];
const RELEASES: VersionKind[] = ["release"];

function Label({ children }: { children: ReactNode }) {
  return (
    <span className="shrink-0 text-xs font-medium text-muted-foreground">
      {children}
    </span>
  );
}

export function CustomForm({
  state,
  dispatch,
  catalog,
  unavailableLoaders,
  language,
  owned,
  unavailableReason,
}: {
  state: NewInstanceState;
  dispatch: Dispatch<NewInstanceAction>;
  catalog: VersionCatalogState;
  unavailableLoaders: Partial<Record<Loader, string>>;
  language: string;
  owned: ReadonlyMap<string, string[]>;
  unavailableReason: string | null;
}) {
  const { t } = useTranslation();
  const [query, setQuery] = useState("");
  const modSets = useModSets();
  useNewInstancePreset(dispatch);

  const entries = useMemo(
    () => toVersionEntries(state.versions),
    [state.versions],
  );
  const counts = useMemo(() => countVersionKinds(entries), [entries]);
  const hasNoReleases = entries.length > 0 && counts.release === 0;
  const hasOthers = counts.snapshot + counts.old > 0;

  const visible = useMemo(
    () =>
      filterVersionEntries(entries, {
        query,
        kinds: hasNoReleases || state.showSnapshots ? ALL_KINDS : RELEASES,
      }),
    [entries, hasNoReleases, query, state.showSnapshots],
  );

  const retry =
    !unavailableReason ? (
      <Button size="sm" variant="outline" onClick={catalog.reload}>
        <RotateCw />
        {t("common.retry")}
      </Button>
    ) : undefined;

  const isModded = state.loader !== "vanilla";
  const loaderName = getLoaderInfo(state.loader).name;
  const hasModSets = isModded && !!modSets && modSets.length > 0;

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4">
      <div className="flex shrink-0 flex-col gap-2">
        <Label>{t("versions.loader")}</Label>
        <LoaderPicker
          value={state.loader}
          unavailable={unavailableLoaders}
          onSelect={(loader) => dispatch({ type: "selectLoader", loader })}
        />
      </div>

      <div className="flex min-h-0 flex-1 flex-col gap-2">
        <div className="flex h-8 shrink-0 items-center gap-4">
          <span className="min-w-0 flex-1">
            <Label>{t("newInstance.minecraftVersion")}</Label>
          </span>
          {!hasNoReleases && hasOthers && (
            <label className="flex shrink-0 cursor-pointer items-center gap-2 text-body text-muted-foreground">
              <Switch
                checked={state.showSnapshots}
                onCheckedChange={(value) =>
                  dispatch({ type: "setSnapshots", value })
                }
              />
              {t("newInstance.allVersions")}
            </label>
          )}
          <div className="relative w-56 shrink-0">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-faint" />
            <Input
              value={query}
              aria-label={t("newInstance.findVersion")}
              placeholder={t("newInstance.findVersion")}
              className="h-8 pl-8"
              spellCheck={false}
              onChange={(event) => setQuery(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Escape" && query) {
                  event.stopPropagation();
                  setQuery("");
                }
              }}
            />
          </div>
        </div>

        <VersionGrid
          entries={visible}
          value={state.minecraftVersion?.id}
          owned={owned}
          language={language}
          label={t("newInstance.minecraftVersion")}
          isLoading={catalog.isLoadingVersions}
          emptyText={
            unavailableReason ??
            (catalog.versionsFailed
              ? t("versions.listLoadError")
              : t("common.notFound"))
          }
          emptyAction={catalog.versionsFailed ? retry : undefined}
          onSelect={(entry) =>
            dispatch({ type: "selectVersion", version: entry.version })
          }
        />
      </div>

      <div className="flex shrink-0 flex-wrap items-stretch gap-2 empty:hidden">
        {isModded && (
          <div className="flex h-9 min-w-0 flex-1 basis-64 items-center gap-2 rounded-lg bg-surface-2 pr-1 pl-3">
            <LoaderIcon loader={state.loader} className="size-4 shrink-0" />
            <span className="min-w-0 truncate text-body text-muted-foreground">
              {t("newInstance.loaderVersionOf", { loader: loaderName })}
            </span>
            {catalog.loaderVersionsFailed && !unavailableReason ? (
              <Button
                size="xs"
                variant="ghost"
                className="ml-auto"
                onClick={catalog.reload}
              >
                <RotateCw />
                {t("common.retry")}
              </Button>
            ) : (
              <VirtualizedSelect
                className="ml-auto w-44 min-w-0"
                size="sm"
                aria-label={t("newInstance.loaderVersionOf", {
                  loader: loaderName,
                })}
                value={state.loaderVersion?.id ?? ""}
                placeholder={
                  !state.minecraftVersion
                    ? t("newInstance.pickVersionFirst")
                    : t("versions.loaderVersion")
                }
                searchPlaceholder={t("common.search")}
                emptyText={t("common.notFound")}
                disabled={
                  !state.minecraftVersion ||
                  catalog.isLoadingLoaderVersions ||
                  state.loaderVersions.length === 0
                }
                options={state.loaderVersions.map((item, index) => ({
                  value: item.id,
                  label: item.id,
                  secondaryLabel:
                    index === 0 ? t("newInstance.latestLoaderVersion") : undefined,
                }))}
                onValueChange={(id) => {
                  const version = state.loaderVersions.find(
                    (item) => item.id === id,
                  );
                  if (version) dispatch({ type: "selectLoaderVersion", version });
                }}
              />
            )}
          </div>
        )}

        {hasModSets && (
          <div className="min-w-0 flex-1 basis-64 rounded-lg bg-surface-2 [&>div]:border-t-0">
            <ModSetPicker
              minecraftVersion={state.minecraftVersion?.id}
              loader={state.loader}
              onMods={(mods) => dispatch({ type: "setMods", mods })}
            />
          </div>
        )}

        <OptiFineCreateRow state={state} dispatch={dispatch} />
      </div>
    </div>
  );
}
