import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "@renderer/utilities/toast";
import {
  CloudOff,
  Download,
  RefreshCcw,
  SearchX,
} from "@/components/icons";
import { IProject, ProjectType, Provider } from "@/types/ModManager";
import type { IVersion } from "@/types/IVersion";
import type { Loader } from "@/types/Loader";
import { Button } from "@/components/ui/button";
import { VirtualizedSelect } from "@/components/ui/virtualized-select";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Empty,
  EmptyHeader,
  EmptyTitle,
} from "@/components/ui/empty";
import { Hint } from "@renderer/components/Hint";
import { SortMenu } from "@renderer/components/SortMenu";
import { LoadMoreRow } from "@renderer/components/LoadMoreRow";
import { CatalogHeader } from "./CatalogHeader";
import { CatalogListSkeleton } from "./CatalogSkeleton";
import { LoaderLabel } from "@renderer/components/Loaders";
import { formatCompactNumber } from "@renderer/utilities/numbers";
import { ignoreFailure } from "@renderer/utilities/ignoreFailure";
import { useEntranceWave } from "@renderer/utilities/useEntranceWave";
import { useLoadOnScroll } from "@renderer/utilities/useLoadOnScroll";
import {
  useCatalogMeta,
  useCatalogSearch,
} from "@renderer/features/mods/useCatalogSearch";
import { ProjectIcon } from "@renderer/features/mods/ProjectIcon";
import { displayTitle } from "@renderer/features/mods/titles";
import { parseProjectLink } from "@renderer/features/mods/projectLinks";
import { openCatalogInstall } from "@renderer/features/catalogInstall/catalogInstallStore";
import { useAtomValue } from "jotai";
import { internetAtom, settingsAtom } from "@renderer/stores/atoms";
import { countFeature } from "@renderer/features/usage/usage";
import { SearchField } from "@renderer/components/SearchField";
import { GrubieMedia } from "@renderer/features/grubie/GrubieMedia";

const api = window.api;

const LOADERS: Loader[] = ["fabric", "neoforge", "forge", "quilt"];
const ANY = "any";

export function CatalogScreen() {
  const { t } = useTranslation();
  const settings = useAtomValue(settingsAtom);
  const isOnline = useAtomValue(internetAtom);
  const [provider, setProvider] = useState<Provider>(Provider.MODRINTH);
  const [projectType, setProjectType] = useState<ProjectType>(ProjectType.MOD);
  const [rawQuery, setRawQuery] = useState("");
  const [query, setQuery] = useState("");
  const [gameVersion, setGameVersion] = useState<string>(ANY);
  const [loader, setLoader] = useState<string>(ANY);
  const [sort, setSort] = useState("");
  const [versions, setVersions] = useState<IVersion[]>([]);

  useEffect(() => {
    let cancelled = false;
    void api.versions
      .getList("vanilla")
      .then((list) => {
        if (!cancelled) {
          setVersions((list ?? []).filter((item) => item.type === "release"));
        }
      })
      .catch(ignoreFailure);
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const text = rawQuery.trim();
    if (/^https?:\/\//i.test(text)) {
      const link = parseProjectLink(text);
      if (!link) return;
      countFeature("mods.catalogLink");
      setRawQuery("");
      void api.modManager
        .resolveLink(link.provider, link.ref, link.projectType)
        .catch(ignoreFailure)
        .then((project) => {
          if (!project) {
            toast.warning(t("modManager.linkNotFound"), {
              description: t("modManager.linkNotFoundHint"),
            });
            return;
          }
          openCatalogInstall(
            project.projectType === ProjectType.MODPACK
              ? {
                  kind: "link",
                  link: { provider: link.provider, target: "modpack", id: project.id },
                }
              : { kind: "project", project },
          );
        });
      return;
    }
    const timer = setTimeout(() => setQuery(rawQuery), 350);
    return () => clearTimeout(timer);
  }, [rawQuery, t]);

  const meta = useCatalogMeta(provider, projectType, isOnline);
  const activeSort = meta.sorts.includes(sort) ? sort : (meta.sorts[0] ?? "");

  const request = useMemo(
    () => ({
      provider,
      projectType,
      query,
      sort: activeSort,
      filters: [],
      gameVersion: gameVersion === ANY ? undefined : gameVersion,
      loader:
        projectType === ProjectType.MOD && loader !== ANY
          ? (loader as Loader)
          : undefined,
    }),
    [activeSort, gameVersion, loader, projectType, provider, query],
  );
  const catalog = useCatalogSearch(request, isOnline && meta.isReady);
  const setScroller = useLoadOnScroll(
    catalog.hasMore &&
      !catalog.isLoading &&
      !catalog.isLoadingMore &&
      !catalog.error,
    () => catalog.loadMore(),
    catalog.items.length,
  );
  const sourceName = provider === Provider.MODRINTH ? "Modrinth" : "CurseForge";
  const isWave = useEntranceWave(catalog.isLoading);
  const lang = settings.lang || "en";

  const open = (project: IProject) =>
    openCatalogInstall({ kind: "project", project });

  return (
    <div className="flex h-full min-h-0 flex-col gap-3">
      <CatalogHeader
        provider={provider}
        projectType={projectType}
        onProviderChange={setProvider}
        onProjectTypeChange={setProjectType}
      />

      <div className="flex shrink-0 items-center gap-2">
        <SearchField
          className="min-w-40 flex-1"
          value={rawQuery}
          placeholder={t("catalog.searchPlaceholder")}
          aria-label={t("catalog.searchPlaceholder")}
          onValueChange={setRawQuery}
        />
        <div className="w-40 shrink-0">
          <VirtualizedSelect
            size="sm"
            aria-label={t("versions.version")}
            value={gameVersion}
            searchPlaceholder={t("common.search")}
            emptyText={t("common.notFound")}
            options={[
              { value: ANY, label: t("catalog.anyVersion") },
              ...versions.map((item) => ({ value: item.id, label: item.id })),
            ]}
            onValueChange={setGameVersion}
          />
        </div>
        {projectType === ProjectType.MOD && (
          <Select value={loader} onValueChange={setLoader}>
            <SelectTrigger
              size="sm"
              className="w-44 shrink-0"
              aria-label={t("versions.loader")}
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ANY}>{t("catalog.anyLoader")}</SelectItem>
              {LOADERS.map((item) => (
                <SelectItem key={item} value={item}>
                  <LoaderLabel loader={item} />
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
        <SortMenu
          value={activeSort}
          disabled={meta.sorts.length === 0}
          options={meta.sorts.map((value) => ({
            value,
            label: t(`modManager.sorts.${value}`),
          }))}
          onChange={setSort}
        />
      </div>

      <div
        ref={setScroller}
        className="surface-lit min-h-0 flex-1 overflow-y-auto rounded-xl bg-surface-2 p-1.5"
      >
        {!isOnline ? (
          <Empty className="h-full">
            <EmptyHeader>
              <GrubieMedia icon={CloudOff} mood="offline" />
              <EmptyTitle>{t("catalog.offline")}</EmptyTitle>
            </EmptyHeader>
          </Empty>
        ) : catalog.isLoading || !meta.isReady ? (
          <CatalogListSkeleton />
        ) : catalog.error && catalog.items.length === 0 ? (
          <Empty className="h-full">
            <EmptyHeader>
              <GrubieMedia icon={CloudOff} mood="offline" />
              <EmptyTitle>{t("catalog.failed", { source: sourceName })}</EmptyTitle>
            </EmptyHeader>
            <Button size="sm" variant="outline" onClick={catalog.reload}>
              <RefreshCcw />
              {t("common.retry")}
            </Button>
          </Empty>
        ) : catalog.items.length === 0 ? (
          <Empty className="h-full">
            <EmptyHeader>
              <GrubieMedia icon={SearchX} mood="search" />
              <EmptyTitle>{t("common.notFound")}</EmptyTitle>
            </EmptyHeader>
          </Empty>
        ) : (
          <div className={isWave ? "result-wave flex flex-col gap-1" : "flex flex-col gap-1"}>
            {catalog.items.map((project, index) => {
              const title = displayTitle(project.title);
              const downloads = formatCompactNumber(project.stats?.downloads, lang);
              return (
                <div
                  key={`${project.provider}:${project.id}`}
                  data-wave-row={index}
                  className="group flex min-h-16 min-w-0 items-center gap-3 rounded-xl px-3 py-2 transition-colors hover:bg-row-hover"
                >
                  <div className="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-surface-3 text-faint">
                    <ProjectIcon src={project.iconUrl} size={40} />
                  </div>
                  <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="flex min-w-0 items-baseline gap-2">
                      <Hint content={project.title} variant="text" truncatedOnly={title === project.title}>
                        <span className="truncate text-sm font-medium text-foreground">{title}</span>
                      </Hint>
                      {project.author?.name && (
                        <span className="max-w-40 shrink-0 truncate text-xs text-faint">
                          {project.author.name}
                        </span>
                      )}
                    </span>
                    {project.description && (
                      <Hint content={project.description} variant="text" truncatedOnly>
                        <span className="line-clamp-2 text-xs leading-4 text-muted-foreground">
                          {project.description}
                        </span>
                      </Hint>
                    )}
                  </div>
                  {downloads && (
                    <Hint content={t("modManager.facts.downloads")}>
                      <span className="flex w-20 shrink-0 items-center justify-end gap-1 text-xs whitespace-nowrap text-faint tabular-nums">
                        <Download className="size-3.5" />
                        {downloads}
                      </span>
                    </Hint>
                  )}
                  <Button
                    size="sm"
                    variant="outline"
                    className="shrink-0"
                    onClick={() => open(project)}
                  >
                    <Download />
                    {t("catalogInstall.install")}
                  </Button>
                </div>
              );
            })}
            <LoadMoreRow
              isLoading={catalog.isLoadingMore}
              failedText={
                catalog.error
                  ? t("catalog.failed", { source: sourceName })
                  : undefined
              }
              onRetry={() => catalog.loadMore(true)}
            />
          </div>
        )}
      </div>
    </div>
  );
}
