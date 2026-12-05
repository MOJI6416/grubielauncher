import { Dispatch, SetStateAction } from "react";
import {
  FilePlus2,
  HardDrive,
  Info,
  Download,
  Layers,
  Library,
  Loader2,
  Package,
  Plus,
  RotateCw,
  ScanSearch,
  SquareSplitHorizontal,
  Search,
  SlidersHorizontal,
} from "@/components/icons";
import { ProjectType, Provider } from "@/types/ModManager";
import { IVersion } from "@/types/IVersion";
import { Loader } from "@/types/Loader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { VirtualizedSelect } from "@/components/ui/virtualized-select";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Hint } from "@renderer/components/Hint";
import { LoaderLabel } from "@renderer/components/Loaders";
import { AskAgentButton } from "@renderer/features/agent/AskAgentButton";
import { ContentEntry } from "./entries";
import { catalogLoaderHintKey } from "./catalogLoader";
import {
  LIBRARY_FACETS,
  LIBRARY_SORTS,
  LibraryFacet,
  LibrarySort,
  catalogFilterKey,
  catalogFilterLabel,
  categoryLocaleKey,
  humanizeFilterName,
  toggleValue,
} from "./filters";
import { SegmentedControl } from "@renderer/components/SegmentedControl";
import { SortMenu } from "@renderer/components/SortMenu";
import type { UpdateChannel } from "@/shared/updateChannel";
import { UpdateChannelItems } from "./UpdateChannelMenu";
import { FilterOptionList, type FilterSection } from "./FilterOptionList";
import { PROJECT_TYPE_ICONS, type Scope } from "./contentManagerParts";

import type { RefObject } from "react";
import type { TFunction } from "i18next";
import type { CategoryCount, LibraryFacetCounts } from "./filters";
import type { IFilterGroup } from "@/types/ModManager";
import type { UpdateCheckResult } from "./useUpdateCheck";
import { ContentProviderIcon } from "@renderer/components/ContentProviderIcon";
import { formatNumber } from "@renderer/utilities/numbers";

export interface ContentToolbarProps {
  browseLoader: Loader | undefined;
  canApplySet: boolean;
  canBrowse: boolean;
  canEdit: boolean;
  catalogFilters: string[];
  catalogProvider: Provider;
  catalogSort: string;
  categoriesLoading: boolean;
  categoryCounts: { categories: CategoryCount[]; libraries: number };
  facetCounts: LibraryFacetCounts;
  filterQuery: string;
  gameVersions: IVersion[];
  hideLibraries: boolean;
  identifiable: ContentEntry[];
  identifyLocal: (onlyKeys?: ReadonlySet<string>) => Promise<void>;
  onFindCulprit?: () => void;
  isBusy: boolean;
  isIdentifying: boolean;
  isModpacks: boolean;
  isOnline: boolean;
  lockedHint?: string;
  libraryCategories: string[];
  libraryEntries: ContentEntry[];
  libraryFacets: LibraryFacet[];
  librarySort: LibrarySort;
  listBusy: boolean;
  loader: Loader | undefined;
  loaderOptions: Loader[];
  meta: { sorts: string[]; filters: IFilterGroup[]; isReady: boolean };
  openSets: (kind: "save" | "apply" | "import") => void;
  pickLocalFiles: () => Promise<void>;
  projectType: ProjectType;
  projectTypes: ProjectType[];
  providers: readonly Provider[];
  rawQuery: string;
  scope: Scope;
  searchRef: RefObject<HTMLInputElement | null>;
  setCatalogFilters: Dispatch<SetStateAction<string[]>>;
  setCatalogLoader: Dispatch<SetStateAction<Loader | null>>;
  setCatalogSort: Dispatch<SetStateAction<string>>;
  setFilterQuery: Dispatch<SetStateAction<string>>;
  setHideLibraries: Dispatch<SetStateAction<boolean>>;
  setLibraryCategories: Dispatch<SetStateAction<string[]>>;
  setLibraryFacets: Dispatch<SetStateAction<LibraryFacet[]>>;
  setLibrarySort: Dispatch<SetStateAction<LibrarySort>>;
  setLoader: (loader: Loader | undefined) => void;
  setProjectType: Dispatch<SetStateAction<ProjectType>>;
  setRawQuery: Dispatch<SetStateAction<string>>;
  setScope: (scope: Scope) => void;
  setVersion: (version: IVersion | undefined) => void;
  t: TFunction<"translation", undefined>;
  translateCategory: (key: string, fallback: string) => string;
  typeCounts: Map<ProjectType, number>;
  updateCheck: UpdateCheckResult;
  updateChannel: {
    instance: UpdateChannel | null;
    inherited: UpdateChannel;
    onChange: (channel: UpdateChannel | null) => void;
  };
  version: IVersion | undefined;
}

function providerName(provider: Provider): string {
  return provider === Provider.CURSEFORGE ? "CurseForge" : "Modrinth";
}

function withCount(label: string, count: number | undefined): string {
  return count === undefined ? label : `${label} · ${formatNumber(count)}`;
}

export function ContentToolbar({
  browseLoader,
  canApplySet,
  canBrowse,
  canEdit,
  catalogFilters,
  catalogProvider,
  catalogSort,
  categoriesLoading,
  categoryCounts,
  facetCounts,
  filterQuery,
  gameVersions,
  hideLibraries,
  identifiable,
  identifyLocal,
  onFindCulprit,
  isBusy,
  isIdentifying,
  isModpacks,
  isOnline,
  lockedHint,
  libraryCategories,
  libraryEntries,
  libraryFacets,
  librarySort,
  listBusy,
  loader,
  loaderOptions,
  meta,
  openSets,
  pickLocalFiles,
  projectType,
  projectTypes,
  providers,
  rawQuery,
  scope,
  searchRef,
  setCatalogFilters,
  setCatalogLoader,
  setCatalogSort,
  setFilterQuery,
  setHideLibraries,
  setLibraryCategories,
  setLibraryFacets,
  setLibrarySort,
  setLoader,
  setProjectType,
  setRawQuery,
  setScope,
  setVersion,
  t,
  translateCategory,
  typeCounts,
  updateCheck,
  updateChannel,
  version,
}: ContentToolbarProps) {
  const libraryFilterCount =
    libraryFacets.length + libraryCategories.length + (hideLibraries ? 1 : 0);

  const filterSectionsForScope: FilterSection[] =
    scope === "library"
      ? [
          {
            key: "facets",
            options: LIBRARY_FACETS.map((facet) => ({
              key: facet,
              label: t(`modManager.facets.${facet}`),
              count: facetCounts[facet],
              checked: libraryFacets.includes(facet),
              disabled:
                facetCounts[facet] === 0 && !libraryFacets.includes(facet),
              onToggle: () =>
                setLibraryFacets(
                  (prev) => toggleValue(prev, facet) as LibraryFacet[],
                ),
            })),
          },
          ...(categoryCounts.categories.length > 0 ||
          hideLibraries ||
          categoriesLoading
            ? [
                {
                  key: "categories",
                  divided: true,
                  title: (
                    <>
                      {translateCategory(
                        "modManager.categories.categories",
                        "Categories",
                      )}
                      <Hint
                        content={t("modManager.categoriesExplain")}
                        className="max-w-64"
                      >
                        <Info
                          aria-label={t("modManager.categoriesExplain")}
                          className="size-3 text-faint"
                        />
                      </Hint>
                      {categoriesLoading && (
                        <Loader2 className="size-3 animate-spin" />
                      )}
                    </>
                  ),
                  options: [
                    ...(categoryCounts.libraries > 0 || hideLibraries
                      ? [
                          {
                            key: "@hideLibraries",
                            label: t("modManager.hideLibraries"),
                            count: categoryCounts.libraries,
                            checked: hideLibraries,
                            onToggle: () => setHideLibraries((prev) => !prev),
                          },
                        ]
                      : []),
                    ...categoryCounts.categories.map(({ slug, count }) => ({
                      key: slug,
                      label: translateCategory(
                        categoryLocaleKey(slug),
                        humanizeFilterName(slug),
                      ),
                      keywords: slug,
                      count,
                      checked: libraryCategories.includes(slug),
                      onToggle: () =>
                        setLibraryCategories((prev) => toggleValue(prev, slug)),
                    })),
                  ],
                },
              ]
            : []),
        ]
      : meta.filters.map((group) => ({
          key: group.title,
          title: translateCategory(
            categoryLocaleKey(group.title),
            humanizeFilterName(group.title),
          ),
          options: group.items.map((item) => {
            const key = catalogFilterKey(item, catalogProvider);
            return {
              key,
              label: catalogFilterLabel(
                item,
                catalogProvider,
                translateCategory,
              ),
              keywords: item.name,
              checked: catalogFilters.includes(key),
              onToggle: () =>
                setCatalogFilters((prev) => toggleValue(prev, key)),
            };
          }),
        }));

  return (
    <>
      <div className="@container flex shrink-0 flex-wrap items-center gap-2 pb-2.5">
        <SegmentedControl
          iconOnly
          value={scope}
          ariaLabel={t("modManager.source")}
          options={[
            ...(!isModpacks
              ? [
                  {
                    value: "library" as Scope,
                    label: t("modManager.library"),
                    icon: <Library className="size-4" />,
                    hint: withCount(
                      t("modManager.library"),
                      projectTypes.length > 1
                        ? undefined
                        : libraryEntries.length,
                    ),
                  },
                ]
              : []),
            ...providers
              .filter(
                (provider) =>
                  provider === Provider.CURSEFORGE ||
                  provider === Provider.MODRINTH,
              )
              .map((provider) => ({
                value: provider as Scope,
                label: providerName(provider),
                icon: (
                  <ContentProviderIcon provider={provider} className="size-4" />
                ),
                disabled: !canBrowse,
              })),
          ]}
          onChange={setScope}
        />

        {!isModpacks && projectTypes.length > 1 && (
          <SegmentedControl
            iconOnly="inactive"
            value={projectType}
            ariaLabel={t("modManager.contentType")}
            options={projectTypes.map((type) => {
              const Icon = PROJECT_TYPE_ICONS[type] ?? Package;
              const label = t(`modManager.projectTypes.${type}`);
              return {
                value: type,
                label,
                icon: <Icon className="size-4" />,
                hint: withCount(
                  label,
                  scope === "library" ? (typeCounts.get(type) ?? 0) : undefined,
                ),
              };
            })}
            onChange={setProjectType}
          />
        )}

        {isModpacks && (
          <>
            <div className="w-28 shrink-0">
              <VirtualizedSelect
                size="sm"
                aria-label={t("versions.version")}
                value={version?.id || ""}
                placeholder={t("versions.version")}
                searchPlaceholder={t("common.search")}
                emptyText={t("common.notFound")}
                options={gameVersions.map((item) => ({
                  value: item.id,
                  label: item.id,
                }))}
                onValueChange={(value) =>
                  setVersion(gameVersions.find((item) => item.id === value))
                }
              />
            </div>

            <Select
              value={loader || ""}
              onValueChange={(value: Loader) => setLoader(value)}
            >
              <SelectTrigger size="sm" className="w-32 shrink-0">
                <SelectValue placeholder={t("versions.loader")} />
              </SelectTrigger>
              <SelectContent>
                {(["forge", "neoforge", "fabric", "quilt"] as Loader[]).map(
                  (item) => (
                    <SelectItem key={item} value={item}>
                      <LoaderLabel loader={item} />
                    </SelectItem>
                  ),
                )}
              </SelectContent>
            </Select>
          </>
        )}

        <div className="relative min-w-32 flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-faint" />
          <Input
            ref={searchRef}
            value={rawQuery}
            className="h-8 pr-8 pl-8"
            placeholder={
              scope === "library"
                ? t("modManager.searchLibrary")
                : t("browser.search")
            }
            onChange={(event) => setRawQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Escape" && rawQuery) {
                event.preventDefault();
                event.stopPropagation();
                setRawQuery("");
              }
            }}
          />
          {(listBusy || (scope === "library" && updateCheck.isChecking)) && (
            <Loader2 className="absolute top-1/2 right-2.5 size-4 -translate-y-1/2 animate-spin text-faint" />
          )}
        </div>

        {scope === "library" ? (
          <SortMenu
            value={librarySort}
            options={LIBRARY_SORTS.map((value) => ({
              value,
              label: t(`modManager.librarySorts.${value}`),
            }))}
            onChange={(value: LibrarySort) => setLibrarySort(value)}
          />
        ) : (
          <SortMenu
            value={catalogSort}
            disabled={meta.sorts.length === 0}
            options={meta.sorts.map((value) => ({
              value,
              label: t(`modManager.sorts.${value}`),
            }))}
            onChange={setCatalogSort}
          />
        )}

        {scope !== "library" && loaderOptions.length > 0 && (
          <Hint
            content={t(catalogLoaderHintKey(loader))}
            side="bottom"
            className="max-w-64"
          >
            <div className="shrink-0">
              <Select
                value={browseLoader ?? loaderOptions[0]}
                onValueChange={(value: Loader) =>
                  setCatalogLoader(value === loader ? null : value)
                }
              >
                <SelectTrigger
                  size="sm"
                  className="w-fit min-w-32"
                  aria-label={t("modManager.catalogLoader")}
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {loaderOptions.map((item) => (
                    <SelectItem key={item} value={item}>
                      <LoaderLabel loader={item} />
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </Hint>
        )}

        <Popover onOpenChange={(open) => !open && setFilterQuery("")}>
          <PopoverTrigger asChild>
            <Button
              size="sm"
              variant="outline"
              className="h-8 shrink-0 px-2.5"
              aria-label={t("modManager.filter")}
            >
              <SlidersHorizontal className="size-4" />
              <span className="hidden @5xl:inline">
                {t("modManager.filter")}
              </span>
              {(scope === "library"
                ? libraryFilterCount
                : catalogFilters.length) > 0 && (
                <span className="ml-0.5 rounded-sm bg-info/15 px-1 font-mono text-3xs text-info tabular-nums">
                  {scope === "library"
                    ? libraryFilterCount
                    : catalogFilters.length}
                </span>
              )}
            </Button>
          </PopoverTrigger>
          <PopoverContent align="end" className="w-72 p-0">
            <FilterOptionList
              sections={filterSectionsForScope}
              query={filterQuery}
              onQueryChange={setFilterQuery}
              placeholder={t("common.search")}
              emptyText={t("common.notFound")}
              isLoading={scope !== "library" && !meta.isReady}
            />
          </PopoverContent>
        </Popover>

        {onFindCulprit && (
          <Hint content={t("bisect.entry.library")} side="bottom">
            <Button
              size="icon-sm"
              variant="outline"
              className="size-8 shrink-0"
              disabled={isBusy}
              aria-label={t("bisect.entry.library")}
              onClick={onFindCulprit}
            >
              <SquareSplitHorizontal className="size-4" />
            </Button>
          </Hint>
        )}

        {scope === "library" &&
          canEdit &&
          !isModpacks &&
          isOnline &&
          identifiable.length > 0 && (
            <Hint
              content={
                lockedHint ??
                (isIdentifying
                  ? t("modManager.identifySearching")
                  : t("modManager.identifyAction"))
              }
              side="bottom"
            >
              <Button
                size="icon-sm"
                variant="outline"
                className="size-8 shrink-0"
                disabled={isBusy || isIdentifying || Boolean(lockedHint)}
                aria-label={t("modManager.identifyAction")}
                onClick={() => void identifyLocal()}
              >
                {isIdentifying ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <ScanSearch className="size-4" />
                )}
              </Button>
            </Hint>
          )}

        {scope === "library" && canEdit && !isModpacks && (
          <DropdownMenu>
            <Hint content={t("modSets.title")} side="bottom">
              <DropdownMenuTrigger asChild>
                <Button
                  size="icon-sm"
                  variant="outline"
                  className="size-8 shrink-0"
                  disabled={isBusy}
                  aria-label={t("modSets.title")}
                >
                  <Layers className="size-4" />
                </Button>
              </DropdownMenuTrigger>
            </Hint>
            <DropdownMenuContent align="end" className="w-72">
              <DropdownMenuLabel className="text-xs leading-snug font-normal text-muted-foreground">
                {t("modSets.explain")}
              </DropdownMenuLabel>
              <DropdownMenuSeparator />
              <Hint content={lockedHint} side="left" wrapperClassName="grid">
                <DropdownMenuItem
                  disabled={!canApplySet || Boolean(lockedHint)}
                  onSelect={() => openSets("apply")}
                >
                  <Layers />
                  {t("modSets.apply")}
                </DropdownMenuItem>
              </Hint>
              <DropdownMenuItem onSelect={() => openSets("save")}>
                <FilePlus2 />
                {t("modSets.saveAll")}
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => openSets("import")}>
                <Download />
                {t("modSets.importCollection")}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        )}

        {scope === "library" && canEdit && !isModpacks && (
          <DropdownMenu>
            <Hint content={t("modManager.updatesMenu")} side="bottom">
              <DropdownMenuTrigger asChild disabled={isBusy}>
                <Button
                  size="icon-sm"
                  variant="outline"
                  className="size-8 shrink-0"
                  aria-label={t("modManager.updatesMenu")}
                >
                  {updateCheck.isChecking ? (
                    <Loader2 className="size-4 animate-spin" />
                  ) : (
                    <RotateCw className="size-4" />
                  )}
                </Button>
              </DropdownMenuTrigger>
            </Hint>
            <DropdownMenuContent align="end" className="w-64">
              <UpdateChannelItems
                instanceChannel={updateChannel.instance}
                inheritedChannel={updateChannel.inherited}
                onCheck={() => updateCheck.check(true)}
                onChange={updateChannel.onChange}
              />
            </DropdownMenuContent>
          </DropdownMenu>
        )}

        {canEdit && !isModpacks && lockedHint && (
          <Hint content={lockedHint} side="bottom">
            <Button
              size="sm"
              variant="outline"
              className="h-8 shrink-0"
              disabled
            >
              <Plus />
              {t("common.add")}
            </Button>
          </Hint>
        )}

        {canEdit && !isModpacks && !lockedHint && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                size="sm"
                variant="outline"
                className="h-8 shrink-0"
                disabled={isBusy}
              >
                <Plus />
                {t("common.add")}
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="min-w-48">
              {providers
                .filter(
                  (provider) =>
                    provider === Provider.CURSEFORGE ||
                    provider === Provider.MODRINTH,
                )
                .map((provider) => (
                  <DropdownMenuItem
                    key={provider}
                    disabled={!canBrowse}
                    onSelect={() => setScope(provider as Scope)}
                  >
                    <ContentProviderIcon provider={provider} />
                    {providerName(provider)}
                  </DropdownMenuItem>
                ))}
              <DropdownMenuSeparator />
              <DropdownMenuItem onSelect={() => void pickLocalFiles()}>
                <HardDrive />
                {t("modManager.addFromDisk")}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        )}

        {!isModpacks && (
          <AskAgentButton
            className="size-8 shrink-0"
            prompt={t("agent.prompts.mods", {
              loader: loader ?? "",
              version: version?.id ?? "",
            })}
          />
        )}
      </div>
    </>
  );
}
