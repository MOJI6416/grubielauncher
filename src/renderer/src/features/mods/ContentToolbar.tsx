import { Dispatch, SetStateAction } from "react";
import {
  ChevronDown,
  Download,
  Ellipsis,
  FilePlus2,
  FileSearch,
  GitBranch,
  HardDrive,
  Info,
  Layers,
  ListFilter,
  Loader2,
  Package,
  PackageSearch,
  Plus,
  RefreshCw,
  Search,
  SquareSplitHorizontal,
} from "@/components/icons";
import { ProjectType, Provider } from "@/types/ModManager";
import { IVersion } from "@/types/IVersion";
import { Loader } from "@/types/Loader";
import { Button } from "@/components/ui/button";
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
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { countFeature } from "@renderer/features/usage/usage";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Hint } from "@renderer/components/Hint";
import { LoaderLabel } from "@renderer/components/Loaders";
import { AskAgentButton } from "@renderer/features/agent/AskAgentButton";
import { ContentEntry } from "./entries";
import {
  ALL_LOADERS,
  catalogLoaderHintKey,
  type CatalogLoaderChoice,
} from "./catalogLoader";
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
import {
  ClearSearchButton,
  clearsOnEscape,
} from "@renderer/components/SearchField";

export interface ContentToolbarProps {
  browseLoader: CatalogLoaderChoice | undefined;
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
  loaderOptions: CatalogLoaderChoice[];
  meta: { sorts: string[]; filters: IFilterGroup[]; isReady: boolean };
  openSets: (kind: "save" | "apply" | "import") => void;
  pickLocalFiles: () => Promise<void>;
  projectType: ProjectType;
  projectTypes: ProjectType[];
  providers: readonly Provider[];
  rawQuery: string;
  scope: Scope;
  browseScope: Scope;
  searchRef: RefObject<HTMLInputElement | null>;
  setCatalogFilters: Dispatch<SetStateAction<string[]>>;
  setCatalogLoader: Dispatch<SetStateAction<CatalogLoaderChoice | null>>;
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
  browseScope,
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

  const filterCount =
    scope === "library" ? libraryFilterCount : catalogFilters.length;
  const catalogProviders = providers.filter(
    (provider) =>
      provider === Provider.CURSEFORGE || provider === Provider.MODRINTH,
  );
  const canManage = scope === "library" && canEdit && !isModpacks;
  const canIdentify = canManage && isOnline && identifiable.length > 0;
  const locked = Boolean(lockedHint);
  const searchLabel =
    scope === "library"
      ? t("modManager.searchLibrary")
      : t("browser.search");

  return (
    <div className="mb-3 flex h-9 min-w-0 shrink-0 items-center gap-2">
      {!isModpacks && (
        <SegmentedControl
          value={scope === "library" ? "library" : "catalog"}
          ariaLabel={t("modManager.source")}
          options={[
            {
              value: "library",
              label: t("modManager.library"),
              hint:
                projectTypes.length > 1
                  ? undefined
                  : withCount(t("modManager.library"), libraryEntries.length),
            },
            {
              value: "catalog",
              label: t("modManager.catalog"),
              disabled: !canBrowse,
            },
          ]}
          onChange={(next) =>
            setScope(next === "library" ? "library" : browseScope)
          }
        />
      )}

      {scope !== "library" && catalogProviders.length > 1 && (
        <SegmentedControl
          iconOnly
          value={scope}
          ariaLabel={t("modManager.source")}
          options={catalogProviders.map((provider) => ({
            value: provider as Scope,
            label: providerName(provider),
            icon: <ContentProviderIcon provider={provider} />,
            disabled: !canBrowse,
          }))}
          onChange={setScope}
        />
      )}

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
              icon: <Icon />,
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

      <label className="flex h-9 w-full max-w-90 min-w-36 flex-1 items-center gap-2 rounded-lg bg-surface-2 pr-1 pl-3 focus-within:ring-2 focus-within:ring-ring">
        {listBusy || (scope === "library" && updateCheck.isChecking) ? (
          <Loader2 className="size-4 shrink-0 animate-spin text-faint" />
        ) : (
          <Search className="size-4 shrink-0 text-faint" />
        )}
        <input
          ref={searchRef}
          value={rawQuery}
          placeholder={searchLabel}
          aria-label={searchLabel}
          className="h-full min-w-0 flex-1 bg-transparent text-body text-foreground outline-none placeholder:text-faint"
          onChange={(event) => setRawQuery(event.target.value)}
          onKeyDown={(event) =>
            clearsOnEscape(event, rawQuery, () => setRawQuery(""))
          }
        />
        {rawQuery && (
          <ClearSearchButton
            onClear={() => {
              setRawQuery("");
              searchRef.current?.focus();
            }}
          />
        )}
        <Popover onOpenChange={(open) => !open && setFilterQuery("")}>
          <Hint
            content={
              filterCount > 0
                ? withCount(t("modManager.filter"), filterCount)
                : t("modManager.filter")
            }
          >
            <PopoverTrigger asChild>
              <Button
                variant="ghost"
                size="icon-xs"
                aria-label={t("modManager.filter")}
                className={cn(
                  "relative shrink-0",
                  filterCount > 0 && "text-foreground",
                )}
              >
                <ListFilter />
                {filterCount > 0 && (
                  <span className="absolute top-1 right-1 size-1.5 rounded-full bg-info" />
                )}
              </Button>
            </PopoverTrigger>
          </Hint>
          <PopoverContent
            align="end"
            collisionPadding={8}
            className="flex max-h-[min(30rem,var(--radix-popover-content-available-height))] w-72 flex-col overflow-hidden p-0"
          >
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
      </label>

      {scope === "library" ? (
        <SortMenu
          labelled
          value={librarySort}
          options={LIBRARY_SORTS.map((value) => ({
            value,
            label: t(`modManager.librarySorts.${value}`),
          }))}
          onChange={(value: LibrarySort) => setLibrarySort(value)}
        />
      ) : (
        <SortMenu
          labelled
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
              onValueChange={(value: CatalogLoaderChoice) =>
                setCatalogLoader(value === loader ? null : value)
              }
            >
              <SelectTrigger
                className="w-fit min-w-32"
                aria-label={t("modManager.catalogLoader")}
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {loaderOptions.map((item) => (
                  <SelectItem key={item} value={item}>
                    {item === ALL_LOADERS ? (
                      t("modManager.allLoaders")
                    ) : (
                      <LoaderLabel loader={item} />
                    )}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </Hint>
      )}

      <span className="ml-auto" />

      {!isModpacks && (
        <AskAgentButton
          className="size-9 shrink-0"
          prompt={t("agent.prompts.mods", {
            loader: loader ?? "",
            version: version?.id ?? "",
          })}
        />
      )}

      {canManage && (
        <DropdownMenu>
          <Hint content={t("common.more")}>
            <DropdownMenuTrigger asChild>
              <Button
                size="icon"
                variant="outline"
                className="shrink-0"
                aria-label={t("common.more")}
              >
                <Ellipsis />
              </Button>
            </DropdownMenuTrigger>
          </Hint>
          <DropdownMenuContent align="end" className="min-w-56">
            <DropdownMenuItem
              disabled={isBusy || updateCheck.isChecking}
              onSelect={() => updateCheck.check(true)}
            >
              <RefreshCw />
              {t("modManager.checkUpdates")}
            </DropdownMenuItem>
            <DropdownMenuSub>
              <DropdownMenuSubTrigger disabled={isBusy}>
                <GitBranch />
                {t("modManager.updateChannel.title")}
              </DropdownMenuSubTrigger>
              <DropdownMenuSubContent className="min-w-56">
                <UpdateChannelItems
                  instanceChannel={updateChannel.instance}
                  inheritedChannel={updateChannel.inherited}
                  onChange={updateChannel.onChange}
                />
              </DropdownMenuSubContent>
            </DropdownMenuSub>
            <DropdownMenuSeparator />
            <DropdownMenuSub>
              <DropdownMenuSubTrigger disabled={isBusy}>
                <Layers />
                {t("modSets.title")}
              </DropdownMenuSubTrigger>
              <DropdownMenuSubContent className="min-w-56">
                <Hint content={lockedHint} side="left" wrapperClassName="grid">
                  <DropdownMenuItem
                    disabled={!canApplySet || locked}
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
              </DropdownMenuSubContent>
            </DropdownMenuSub>
            {onFindCulprit && (
              <DropdownMenuItem disabled={isBusy} onSelect={onFindCulprit}>
                <SquareSplitHorizontal />
                {t("modManager.findCulprit")}
              </DropdownMenuItem>
            )}
            {canIdentify && (
              <Hint content={lockedHint} side="left" wrapperClassName="grid">
                <DropdownMenuItem
                  disabled={isBusy || isIdentifying || locked}
                  onSelect={() => void identifyLocal()}
                >
                  {isIdentifying ? (
                    <Loader2 className="animate-spin" />
                  ) : (
                    <FileSearch />
                  )}
                  {t("modManager.identifyAction")}
                </DropdownMenuItem>
              </Hint>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      )}

      {canManage && (
        <div className="flex shrink-0 items-center">
          <Hint content={lockedHint}>
            <Button
              variant="outline"
              className="rounded-r-none border-r-0 text-body"
              disabled={isBusy || locked || !canBrowse}
              onClick={() => {
                countFeature("mods.add");
                setScope(browseScope);
              }}
            >
              <Plus />
              {t("common.add")}
            </Button>
          </Hint>
          <DropdownMenu>
            <Hint content={lockedHint ?? t("modManager.addWays")}>
              <DropdownMenuTrigger asChild disabled={isBusy || locked}>
                <Button
                  variant="outline"
                  size="icon"
                  className="w-8 rounded-l-none"
                  aria-label={t("modManager.addWays")}
                >
                  <ChevronDown />
                </Button>
              </DropdownMenuTrigger>
            </Hint>
            <DropdownMenuContent align="end" className="min-w-52">
              <DropdownMenuItem
                disabled={!canBrowse}
                onSelect={() => {
                  countFeature("mods.addMenu");
                  setScope(browseScope);
                }}
              >
                <PackageSearch />
                {t("modManager.browseCatalog")}
              </DropdownMenuItem>
              <DropdownMenuItem
                onSelect={() => {
                  countFeature("mods.addMenu");
                  void pickLocalFiles();
                }}
              >
                <HardDrive />
                {t("modManager.addFromDisk")}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      )}
    </div>
  );
}
