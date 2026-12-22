import {
  type DragEvent,
  useCallback,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useTranslation } from "react-i18next";
import { useAtomValue } from "jotai";
import { useVirtualizer } from "@tanstack/react-virtual";
import { toast } from "@renderer/utilities/toast";
import { FilePlus2 } from "@/components/icons";
import {
  DependencyType,
  IAddedLocalProject,
  ILocalIdentifyMatch,
  ILocalProject,
  LocalModDependencyIndex,
  IModpack,
  IProject,
  IProjectAuthor,
  IVersion as ModVersion,
  IVersionDependency,
  ProjectType,
  Provider,
} from "@/types/ModManager";
import { IVersion } from "@/types/IVersion";
import { Loader } from "@/types/Loader";
import {
  accountAtom,
  internetAtom,
  isDownloadedVersionAtom,
  pathsAtom,
  selectedVersionAtom,
  serverAtom,
  settingsAtom,
} from "@renderer/stores/atoms";
import {
  MatchableProject,
  buildInstalledIndex,
  findInstalledProject,
  planDeletion,
  sharesFile,
} from "@renderer/utilities/mod";
import { showFailureToast } from "@renderer/utilities/failures";
import { showUndoToast } from "@renderer/utilities/undoToast";
import {
  hasOpenLayerOver,
  isInnerControl,
} from "@renderer/utilities/openLayer";
import { isRowFocused } from "./rowFocus";
import { useLatestRef } from "@renderer/utilities/useLatestRef";
import { parseProjectLink } from "./projectLinks";
import {
  isFileDrag,
  isLinkDrag,
  readDraggedLink,
  startContentDrag,
} from "./contentDrag";
import { parseCollectionRef } from "@renderer/features/modSets/modSets";
import { openCatalogInstall } from "@renderer/features/catalogInstall/catalogInstallStore";
import { displayTitle } from "./titles";
import {
  type SelectionGesture,
  TOGGLE_GESTURE,
  applySelectionGesture,
  nextSelectionAnchor,
} from "@renderer/utilities/rangeSelection";
import {
  getLocalPathFromFileUrl,
  toFileUrl,
} from "@renderer/utilities/exportVersion";
import { IBlockedMod } from "@renderer/components/Modals/BlockedMods";
import { AI_PROMPT_MAX_CHARS } from "@/shared/config";
import { splitOrnitheGeneration } from "@/shared/profileLoaders";
import {
  ContentEntry,
  buildLibraryEntries,
  entryKey,
  canToggleType,
  fromCatalogProject,
  installedEntry,
  installedKey,
  isSameLocalProject,
  withInstalled,
} from "./entries";
import {
  AUTHOR_CHIP_KEY,
  CATEGORY_CHIP_PREFIX,
  HIDE_LIBRARIES_CHIP_KEY,
  LibraryFacet,
  LibrarySort,
  buildCatalogChips,
  categoryLocaleKey,
  countLibraryCategories,
  countLibraryFacets,
  filterLibraryEntries,
  findDuplicates,
  humanizeFilterName,
  sortLibraryEntries,
  toggleValue,
} from "./filters";
import { getDefaultStore } from "jotai";
import { navigate } from "@renderer/navigation/navigate";
import { instanceKey } from "@renderer/features/instances/selectors";
import {
  bisectSetupAtom,
  useBisectSession,
} from "@renderer/features/bisect/bisectStore";
import { useModIdConflicts } from "./useModIdConflicts";
import { ModIdConflictDialog } from "./ModIdConflictDialog";
import { useModCategories } from "./useModCategories";
import { useModGroups } from "./useModGroups";
import {
  type DisplayItem,
  UNGROUPED_ID,
  addGroup,
  assignToGroup,
  groupOf,
  groupRows,
  removeGroup,
  renameGroup,
  toggleGroupCollapsed,
} from "./modGroups";
import {
  ModSetsDialog,
  type ModSetsDialogMode,
} from "@renderer/features/modSets/ModSetsDialog";
import {
  applyUpdates,
  isCheckableProject,
  planQuickInstall,
  toLocalProject,
} from "./updates";
import { useCatalogMeta, useCatalogSearch } from "./useCatalogSearch";
import { useCatalogAvailability } from "./useCatalogAvailability";
import {
  BROWSE_PREFERENCE,
  CATALOG_PROVIDERS,
  CatalogProvider,
  CatalogTarget,
  libraryTypes,
  providerTypes,
  WORLDS_TAB_TYPES,
} from "./catalogAvailability";
import { createOrnitheVersionGuard } from "./ornitheVersions";
import { useUpdateCheck } from "./useUpdateCheck";
import { modRelations, planDisable, planEnable } from "./modRelations";
import {
  resolveUpdateChannel,
  type UpdateChannel,
} from "@/shared/updateChannel";
import { toggleModFile, useModFileStates } from "./useModFileStates";
import {
  folderNameForType,
  forgetAllModFiles,
  forgetModFiles,
  listModFiles,
} from "./modFiles";
import { requiredWithoutFile } from "./requiredFiles";
import { TrashEntry, listTrash, trashFolder, trashPaths } from "./trash";
import { useDetailPanelWidth } from "./detailWidth";
import { installQueue } from "@renderer/features/install/installQueue";
import { installingVersionAtom } from "@renderer/features/install/installUi";
import { ROW_HEIGHT, type ContentRowActions } from "./ContentRow";
import {
  type ContentActionContext,
  detailContentActions,
  installedContentActions,
  rowContentActions,
} from "./contentActions";
import { GROUP_HEADER_HEIGHT, type GroupHeaderActions } from "./GroupHeader";
import { ModGroupDialog } from "./ModGroupDialog";
import { DetailProgress } from "./ContentDetails";
import { withExtractProgress } from "@renderer/utilities/archiveProgress";
import { ImportMode } from "./ImportLocalDialog";
import { IdentifyReport } from "./IdentifyLocalDialog";
import { isIdentifiable, linkIdentified } from "./identify";
import {
  ALL_LOADERS,
  type CatalogLoaderChoice,
  catalogLoaderChoices,
  catalogLoaderOptions,
  hasConnector,
  needsConnector,
  projectLoaderOrder,
  sharedTagLoader,
  skipsDependencies,
} from "./catalogLoader";
import {
  LOCAL_IMPORT_EXTENSIONS,
  isImportableFileName,
  buildImportEntry,
  buildInvalidEntry,
  findForeignFiles,
  mapWithConcurrency,
} from "./localImport";
import { useEntranceWave } from "@renderer/utilities/useEntranceWave";
import { type DetailState, type Scope } from "./contentManagerParts";
import { ContentToolbar } from "./ContentToolbar";
import { ContentStatusBar } from "./ContentStatusBar";
import { ContentDialogs } from "./ContentDialogs";
import { ContentListPane } from "./ContentListPane";
import { shaderSupport } from "./shaderSupport";
import { ignoreFailure } from "@renderer/utilities/ignoreFailure";
import type { CommitMods } from "./contentCommit";
import { isLockedWhileRunning, typesWhileRunning } from "./runningLock";
import { countFeature } from "@renderer/features/usage/usage";

const api = window.api;

const LISTED_TITLES = 3;

function listTitles(projects: ILocalProject[]): string {
  const titles = projects.slice(0, LISTED_TITLES).map((item) => item.title);
  return projects.length > LISTED_TITLES ? `${titles.join(", ")}…` : titles.join(", ");
}

type DoneAction =
  | "installed"
  | "added"
  | "restored"
  | "removed"
  | "updated"
  | "enabled"
  | "disabled";

const COUNTED_TYPES = new Set<ProjectType>([
  ProjectType.MOD,
  ProjectType.RESOURCEPACK,
  ProjectType.SHADER,
  ProjectType.PLUGIN,
  ProjectType.WORLD,
  ProjectType.DATAPACK,
]);

function countKey(items: ILocalProject[]): string {
  const types = new Set(items.map((item) => item.projectType));
  const [only] = types;
  return types.size === 1 && COUNTED_TYPES.has(only) ? only : "mixed";
}

const TRASH_HIDDEN_KEY = "grubie:trashBarHidden:";

function readTrashHiddenAt(instancePath: string): number {
  try {
    return Number(localStorage.getItem(TRASH_HIDDEN_KEY + instancePath)) || 0;
  } catch {
    return 0;
  }
}

function writeTrashHiddenAt(instancePath: string, at: number) {
  try {
    localStorage.setItem(TRASH_HIDDEN_KEY + instancePath, String(at));
  } catch {}
}
const LOCAL_IMPORT_CONCURRENCY = 4;

interface FolderState {
  projectType: ProjectType;
  listing: Set<string>;
  managed: Partial<Record<ProjectType, string[]>> | null;
}

const knownFolderStates = new Map<string, FolderState>();
const knownTrash = new Map<string, TrashEntry[]>();

function toModVersion(mod: ILocalProject): ModVersion[] {
  if (!mod.version) return [];
  return [
    {
      id: mod.version.id,
      name: mod.version.files[0]?.filename ?? mod.version.id,
      dependencies: [],
      downloads: -1,
      files: mod.version.files,
    },
  ];
}

export function ContentManager({
  mods,
  commitMods,
  awaitedKeys = null,
  onClose,
  version,
  loader,
  isModpacks,
  setVersion,
  setLoader,
  setModpack,
  running = false,
  versionPath,
  canEdit: canEditProp,
  onOpenWorlds,
}: {
  mods: ILocalProject[];
  commitMods: CommitMods;
  awaitedKeys?: ReadonlySet<string> | null;
  onClose: (modpack?: IModpack) => void;
  version: IVersion | undefined;
  loader: Loader | undefined;
  isModpacks: boolean;
  setVersion: (version: IVersion | undefined) => void;
  setLoader: (loader: Loader | undefined) => void;
  setModpack: (modpack: IModpack) => void;
  running?: boolean;
  versionPath?: string;
  canEdit?: boolean;
  onOpenWorlds?: () => void;
}) {
  const { t } = useTranslation();
  const translateCategory = useCallback(
    (key: string, fallback: string) => t(key, { defaultValue: fallback }),
    [t],
  );

  const settings = useAtomValue(settingsAtom);
  const account = useAtomValue(accountAtom);
  const paths = useAtomValue(pathsAtom);
  const server = useAtomValue(serverAtom);
  const selectedVersion = useAtomValue(selectedVersionAtom);
  const isDownloadedVersion = useAtomValue(isDownloadedVersionAtom);
  const isOnline = useAtomValue(internetAtom);
  const bisectSession = useBisectSession(
    versionPath && versionPath === selectedVersion?.versionPath
      ? versionPath
      : undefined,
  );
  const isBisecting = !!bisectSession;

  const lang = settings.lang || "en";
  const sizeUnits = useMemo(
    () => [
      t("sizes.0"),
      t("sizes.1"),
      t("sizes.2"),
      t("sizes.3"),
      t("sizes.4"),
    ],
    [t],
  );

  const isSelectedInstance =
    Boolean(versionPath) && versionPath === selectedVersion?.versionPath;
  const instancePath = isSelectedInstance ? versionPath : undefined;
  const canEdit =
    canEditProp ??
    (isSelectedInstance ? !isDownloadedVersion : true);
  const canBrowse = isModpacks || (canEdit && isOnline);

  const [pendingRemoved, setPendingRemoved] = useState<ILocalProject[]>([]);

  const doneTitle = useCallback(
    (action: DoneAction, items: ILocalProject[]) => ({
      title: t(`modManager.done.${action}`),
      subject:
        items.length === 1
          ? displayTitle(items[0].title)
          : t(`modManager.count.${countKey(items)}`, { count: items.length }),
    }),
    [t],
  );

  const typeCounts = useMemo(() => {
    const counts = new Map<ProjectType, number>();
    for (const mod of mods) {
      counts.set(mod.projectType, (counts.get(mod.projectType) ?? 0) + 1);
    }
    return counts;
  }, [mods]);

  const catalogTarget = useMemo<CatalogTarget>(
    () => ({ loader, server, mcVersion: version?.id }),
    [loader, server, version?.id],
  );
  const availability = useCatalogAvailability(
    catalogTarget,
    !isModpacks && canBrowse,
  );

  const typesForScope = useCallback(
    (target: Scope): ProjectType[] => {
      if (isModpacks) return [ProjectType.MODPACK];
      const types =
        target === "library"
          ? libraryTypes(catalogTarget, availability, typeCounts)
          : providerTypes(
              target as CatalogProvider,
              catalogTarget,
              availability,
            );
      return running ? typesWhileRunning(types, target === "library") : types;
    },
    [availability, catalogTarget, isModpacks, running, typeCounts],
  );

  const isLocked = useCallback(
    (type: ProjectType) =>
      (running && isLockedWhileRunning(type)) ||
      (isBisecting && type === ProjectType.MOD),
    [isBisecting, running],
  );
  const lockedHintFor = useCallback(
    (type: ProjectType) =>
      isBisecting && type === ProjectType.MOD
        ? t("bisect.locked")
        : isLocked(type)
          ? t("modManager.runningLocked")
          : undefined,
    [isBisecting, isLocked, t],
  );
  const warnLocked = useCallback(
    (type: ProjectType) => {
      if (isBisecting && type === ProjectType.MOD) {
        toast.warning(t("bisect.lockedTitle"), {
          description: t("bisect.lockedHint"),
        });
      } else {
        toast.warning(t("modManager.runningLocked"));
      }
    },
    [isBisecting, t],
  );

  const visibleProviders = useMemo(
    () =>
      isModpacks
        ? [...CATALOG_PROVIDERS]
        : CATALOG_PROVIDERS.filter(
            (provider) => typesForScope(provider).length > 0,
          ),
    [isModpacks, typesForScope],
  );

  const [scope, setScope] = useState<Scope>(
    isModpacks ? Provider.CURSEFORGE : "library",
  );
  const projectTypes = useMemo(
    () => typesForScope(scope),
    [scope, typesForScope],
  );
  const [projectType, setProjectType] = useState<ProjectType>(
    () => projectTypes[0] ?? ProjectType.MOD,
  );
  const lockedHint = lockedHintFor(projectType);

  const [catalogAuthor, setCatalogAuthor] = useState<{
    provider: Provider;
    author: IProjectAuthor;
  } | null>(null);

  const changeScope = useCallback(
    (next: Scope) => {
      setScope(next);
      setCatalogAuthor((prev) => (prev && prev.provider === next ? prev : null));
      const types = typesForScope(next);
      if (types.length > 0 && !types.includes(projectType)) {
        setProjectType(types[0]);
      }
    },
    [projectType, typesForScope],
  );

  const browseScope: Scope =
    BROWSE_PREFERENCE.find(
      (provider) =>
        visibleProviders.includes(provider) &&
        typesForScope(provider).includes(projectType),
    ) ??
    visibleProviders[0] ??
    Provider.MODRINTH;
  const [rawQuery, setRawQuery] = useState("");
  const [catalogQuery, setQuery] = useState("");
  const libraryQuery = useDeferredValue(rawQuery);
  const query = scope === "library" ? libraryQuery : catalogQuery;
  const [librarySort, setLibrarySort] = useState<LibrarySort>("name");
  const [libraryFacets, setLibraryFacets] = useState<LibraryFacet[]>([]);
  const [libraryCategories, setLibraryCategories] = useState<string[]>([]);
  const [hideLibraries, setHideLibraries] = useState(false);
  const [catalogSort, setCatalogSort] = useState("");
  const [catalogFilters, setCatalogFilters] = useState<string[]>([]);
  const [catalogLoader, setCatalogLoader] =
    useState<CatalogLoaderChoice | null>(null);
  const [filterQuery, setFilterQuery] = useState("");
  const [selection, setSelection] = useState<Set<string>>(new Set());
  const [activeIndex, setActiveIndex] = useState(-1);
  const [detail, setDetail] = useState<DetailState | null>(null);
  const [detailStack, setDetailStack] = useState<ContentEntry[]>([]);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [isBusy, setIsBusy] = useState(false);
  const [localDependencyScan, setLocalDependencyScan] = useState<{
    path: string;
    index: LocalModDependencyIndex;
  } | null>(null);
  const localDependencies =
    localDependencyScan && localDependencyScan.path === instancePath
      ? localDependencyScan.index
      : undefined;
  const deletionRequestRef = useRef(0);
  const checkingDeletionRef = useRef(false);
  useEffect(
    () => () => {
      deletionRequestRef.current++;
    },
    [instancePath],
  );
  const [fileRevision, setFileRevision] = useState(0);
  const [importing, setImporting] = useState<IAddedLocalProject[]>([]);
  const [importMode, setImportMode] = useState<ImportMode>("import");
  const [importProgress, setImportProgress] = useState(0);
  const [isImportOpen, setIsImportOpen] = useState(false);
  const [isDropActive, setIsDropActive] = useState(false);
  const [blockedMods, setBlockedMods] = useState<IBlockedMod[]>([]);
  const [downloadPercent, setDownloadPercent] = useState(0);
  const [modpackStage, setModpackStage] = useState<
    "download" | "extract" | null
  >(null);
  const [extractPercent, setExtractPercent] = useState<number | null>(null);

  useEffect(() => {
    if (!modpackStage) setExtractPercent(null);
  }, [modpackStage]);
  const [isTranslating, setIsTranslating] = useState(false);
  const [gameVersions, setGameVersions] = useState<IVersion[]>([]);
  const [trashEntries, setTrashEntries] = useState<TrashEntry[]>(
    () => (instancePath && knownTrash.get(instancePath)) || [],
  );
  const [trashHiddenAt, setTrashHiddenAt] = useState(0);
  const [isClearTrashOpen, setIsClearTrashOpen] = useState(false);
  const splitRef = useRef<HTMLDivElement | null>(null);
  const detailWidth = useDetailPanelWidth(splitRef);
  const [isIdentifying, setIsIdentifying] = useState(false);
  const [identifyReport, setIdentifyReport] = useState<IdentifyReport | null>(
    null,
  );
  const [folderState, setFolderState] = useState<FolderState | null>(
    () =>
      (instancePath &&
        knownFolderStates.get(`${instancePath}|${projectType}`)) ||
      null,
  );

  const [listElement, setListElement] = useState<HTMLDivElement | null>(null);
  const searchRef = useRef<HTMLInputElement | null>(null);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const detailRequestRef = useRef(0);
  const translationsRef = useRef(
    new Map<string, { description?: string; body?: string }>(),
  );

  useEffect(() => {
    if (projectTypes.includes(projectType)) return;
    setProjectType(projectTypes[0] ?? ProjectType.MOD);
  }, [projectTypes, projectType]);

  useEffect(() => {
    if (scope === "library") return;
    if (!canBrowse || !visibleProviders.includes(scope as CatalogProvider)) {
      setScope("library");
    }
  }, [canBrowse, scope, visibleProviders]);

  useEffect(() => {
    const timer = setTimeout(() => setQuery(rawQuery), 350);
    return () => clearTimeout(timer);
  }, [rawQuery]);

  useEffect(() => {
    if (modpackStage !== "download") return;
    setDownloadPercent(0);
    return api.events.onDownloaderInfo((info) =>
      setDownloadPercent(info?.progressPercent ?? 0),
    );
  }, [modpackStage]);

  useEffect(() => {
    if (!instancePath) return;

    forgetAllModFiles(instancePath);
    setFileRevision((value) => value + 1);
  }, [instancePath]);

  useEffect(() => {
    return installQueue.subscribeSettled(() => {
      if (!instancePath) return;

      void forgetModFiles(instancePath, projectType).then(() =>
        setFileRevision((value) => value + 1),
      );
    });
  }, [projectType, instancePath]);

  useEffect(() => {
    if (!isModpacks) return;
    let cancelled = false;

    api.versions
      .getList("vanilla")
      .then((list) => {
        if (!cancelled) setGameVersions(list ?? []);
      })
      .catch(ignoreFailure);

    return () => {
      cancelled = true;
    };
  }, [isModpacks]);

  const catalogProvider =
    scope === "library" ? Provider.CURSEFORGE : (scope as Provider);

  const activeAuthor =
    scope !== "library" && catalogAuthor?.provider === catalogProvider
      ? catalogAuthor.author
      : null;

  const canFilterByAuthor = useCallback(
    (provider: Provider) =>
      canBrowse && visibleProviders.includes(provider as CatalogProvider),
    [canBrowse, visibleProviders],
  );

  const filterByAuthor = useCallback(
    (provider: Provider, author: IProjectAuthor) => {
      if (!canFilterByAuthor(provider)) return;
      setCatalogAuthor({ provider, author });
      countFeature("mods.authorSearch");
      setRawQuery("");
      setQuery("");
      setCatalogFilters([]);
      changeScope(provider as CatalogProvider);
    },
    [canFilterByAuthor, changeScope],
  );

  const meta = useCatalogMeta(
    catalogProvider,
    projectType,
    scope !== "library",
  );

  useEffect(() => {
    setCatalogSort(meta.sorts[0] ?? "");
    setCatalogFilters([]);
  }, [meta.sorts, catalogProvider, projectType]);

  const resolvedLoader = useMemo(() => {
    if (isModpacks) return loader;
    if (projectType === ProjectType.PLUGIN && server)
      return server.core as unknown as Loader;
    return loader;
  }, [isModpacks, loader, projectType, server]);

  const loaderOptions = useMemo(
    () => (isModpacks ? [] : catalogLoaderOptions(loader, projectType)),
    [isModpacks, loader, projectType],
  );

  const loaderChoices = useMemo(
    () => (isModpacks ? [] : catalogLoaderChoices(loader, projectType)),
    [isModpacks, loader, projectType],
  );

  const overrideLoader =
    scope !== "library" &&
    catalogLoader &&
    catalogLoader !== ALL_LOADERS &&
    catalogLoader !== loader &&
    loaderOptions.includes(catalogLoader)
      ? catalogLoader
      : undefined;

  const browseLoaders = useMemo(
    () =>
      scope !== "library" &&
      catalogLoader === ALL_LOADERS &&
      loaderChoices.includes(ALL_LOADERS)
        ? loaderOptions
        : undefined,
    [catalogLoader, loaderChoices, loaderOptions, scope],
  );

  const browseLoader = overrideLoader ?? resolvedLoader;

  const isCatalogReady = meta.isReady;

  const catalog = useCatalogSearch(
    {
      provider: catalogProvider,
      projectType,
      query,
      sort: catalogSort,
      filters: catalogFilters,
      gameVersion: version?.id,
      loader: browseLoader,
      loaders: browseLoaders,
      author: activeAuthor?.id,
    },
    scope !== "library" && isCatalogReady,
  );

  const installedIndex = useMemo(() => buildInstalledIndex(mods), [mods]);
  const findInstalled = useCallback(
    (project: MatchableProject) =>
      findInstalledProject(installedIndex, project),
    [installedIndex],
  );

  const libraryEntries = useMemo(
    () => buildLibraryEntries(mods, pendingRemoved, projectType),
    [mods, pendingRemoved, projectType],
  );

  const fileStates = useModFileStates(
    instancePath,
    projectType,
    libraryEntries,
    fileRevision,
  );

  const ornitheLoaderId = isSelectedInstance
    ? selectedVersion?.version.loader.version?.id
    : undefined;
  const ornitheGuard = useMemo(
    () =>
      loader === "ornithe" && version?.id && !isModpacks
        ? createOrnitheVersionGuard({
            minecraftVersion: version.id,
            instanceGeneration: splitOrnitheGeneration(ornitheLoaderId ?? "")
              .generation,
            probe: api.modManager.ornitheGeneration,
          })
        : undefined,
    [isModpacks, loader, ornitheLoaderId, version?.id],
  );

  const instanceConf = isSelectedInstance ? selectedVersion : undefined;
  const installingVersion = useAtomValue(installingVersionAtom);
  const isInstalling =
    Boolean(instanceConf) && installingVersion === instanceConf?.version.name;
  const isBeingInstalled = useCallback(
    (key: string) => (awaitedKeys ? awaitedKeys.has(key) : isInstalling),
    [awaitedKeys, isInstalling],
  );
  const [instanceChannel, setInstanceChannel] = useState<UpdateChannel | null>(
    () => instanceConf?.version.updateChannel ?? null,
  );
  const inheritedChannel = resolveUpdateChannel({
    global: settings.modUpdateChannel,
    gameVersionType: version?.type,
  });
  const effectiveChannel = instanceChannel ?? inheritedChannel;
  const changeUpdateChannel = useCallback(
    (next: UpdateChannel | null) => {
      if (!instanceConf) return;
      const previous = instanceConf.version.updateChannel ?? null;
      countFeature("mods.updateChannel");
      if (next) instanceConf.version.updateChannel = next;
      else delete instanceConf.version.updateChannel;
      setInstanceChannel(next);
      void instanceConf.save().then((saved) => {
        if (saved) return;
        if (previous) instanceConf.version.updateChannel = previous;
        else delete instanceConf.version.updateChannel;
        setInstanceChannel(previous);
        showFailureToast(t("modManager.failed.change"), undefined, {
          channels: ["version:save"],
        });
      });
    },
    [instanceConf, t],
  );
  const updateChannelControl = useMemo(
    () => ({
      instance: instanceChannel,
      inherited: inheritedChannel,
      onChange: changeUpdateChannel,
    }),
    [changeUpdateChannel, inheritedChannel, instanceChannel],
  );

  const updateCheck = useUpdateCheck({
    mods,
    projectType,
    gameVersion: version?.id,
    loader: resolvedLoader ?? "vanilla",
    channel: effectiveChannel,
    enabled: scope === "library" && canEdit && isOnline && !isModpacks,
    keepsUpdate: ornitheGuard?.keepsGeneration,
  });

  const duplicates = useMemo(
    () => findDuplicates(libraryEntries, updateCheck.unavailable),
    [libraryEntries, updateCheck.unavailable],
  );
  const modIdConflicts = useModIdConflicts(
    instancePath,
    scope === "library" && projectType === ProjectType.MOD && !isModpacks,
    mods,
    fileRevision,
  );
  const [isConflictDialogOpen, setIsConflictDialogOpen] = useState(false);

  const foreignKeys = useMemo(
    () =>
      new Set(
        libraryEntries
          .filter(
            (entry) =>
              entry.installed?.loader && entry.installed.loader !== loader,
          )
          .map((entry) => entry.key),
      ),
    [libraryEntries, loader],
  );

  const modCategories = useModCategories(
    libraryEntries,
    scope === "library" && isOnline,
  );

  useEffect(() => {
    setLibraryCategories([]);
  }, [projectType]);

  const [packKeys, setPackKeys] = useState<Set<string> | null>(null);
  useEffect(() => {
    setPackKeys(null);
    if (!instancePath || isModpacks) return;
    let cancelled = false;
    void api.modpack
      .readBase(instancePath)
      .catch(ignoreFailure)
      .then((base) => {
        if (cancelled || !base) return;
        setPackKeys(new Set(base.projects.map((project) => project.key)));
      });
    return () => {
      cancelled = true;
    };
  }, [instancePath, isModpacks]);

  const libraryMarks = useMemo(
    () => ({
      updatable: updateCheck.updatable,
      disabled: fileStates.disabled,
      duplicates:
        modIdConflicts.keys.size > 0
          ? new Set([...duplicates.all, ...modIdConflicts.keys])
          : duplicates.all,
      foreign: foreignKeys,
      categories: modCategories.categories,
      packKeys,
    }),
    [
      duplicates,
      modIdConflicts.keys,
      fileStates.disabled,
      foreignKeys,
      modCategories.categories,
      packKeys,
      updateCheck.updatable,
    ],
  );

  const facetCounts = useMemo(
    () => countLibraryFacets(libraryEntries, libraryMarks),
    [libraryEntries, libraryMarks],
  );

  const categoryCounts = useMemo(
    () => countLibraryCategories(libraryEntries, modCategories.categories),
    [libraryEntries, modCategories.categories],
  );

  const [fileTimes, setFileTimes] = useState<Record<string, number>>({});
  const needsFileTimes = scope === "library" && librarySort === "recent";

  useEffect(() => {
    if (!needsFileTimes || !instancePath) return;

    let cancelled = false;
    void api.modManager
      .fileTimes(instancePath, projectType)
      .catch(ignoreFailure)
      .then((times) => {
        if (!cancelled) setFileTimes(times ?? {});
      });

    return () => {
      cancelled = true;
    };
  }, [needsFileTimes, instancePath, projectType, fileRevision]);

  const changedAt = useMemo(() => {
    const times = new Map<string, number>();
    if (!needsFileTimes) return times;

    for (const entry of libraryEntries) {
      const stamped = Date.parse(entry.installed?.updatedAt ?? "");
      const onDisk = Math.max(
        fileTimes[entry.fileName] ?? 0,
        fileTimes[`${entry.fileName}.disabled`] ?? 0,
      );
      const value = Math.max(Number.isNaN(stamped) ? 0 : stamped, onDisk);
      if (value > 0) times.set(entry.key, value);
    }

    return times;
  }, [fileTimes, libraryEntries, needsFileTimes]);

  const modGroups = useModGroups(
    !isModpacks && canEdit ? instancePath : undefined,
  );

  const listing = useMemo<{ rows: ContentEntry[]; items: DisplayItem[] }>(() => {
    if (scope === "library") {
      const filtered = filterLibraryEntries(
        libraryEntries,
        {
          query,
          facets: libraryFacets,
          sort: librarySort,
          categories: libraryCategories,
          hideLibraries,
        },
        libraryMarks,
      );
      return groupRows(
        sortLibraryEntries(
          filtered,
          librarySort,
          updateCheck.updatable,
          changedAt,
        ),
        modGroups.groups,
        query.length > 0 ||
          libraryFacets.length > 0 ||
          libraryCategories.length > 0 ||
          hideLibraries,
      );
    }

    const catalogRows = catalog.items.map((project) =>
      fromCatalogProject(project, findInstalled(project) ?? null),
    );
    return {
      rows: catalogRows,
      items: catalogRows.map((entry, rowIndex) => ({
        kind: "row" as const,
        entry,
        rowIndex,
      })),
    };
  }, [
    scope,
    libraryEntries,
    query,
    libraryFacets,
    librarySort,
    libraryCategories,
    hideLibraries,
    libraryMarks,
    updateCheck.updatable,
    changedAt,
    catalog.items,
    findInstalled,
    modGroups.groups,
  ]);

  const rows = listing.rows;
  const displayItems = listing.items;
  const displayIndexOfRow = useMemo(() => {
    const indexes: number[] = [];
    displayItems.forEach((item, index) => {
      if (item.kind === "row") indexes[item.rowIndex] = index;
    });
    return indexes;
  }, [displayItems]);

  const itemKey = useCallback(
    (index: number) => {
      const item = displayItems[index];
      if (!item) return index;
      return item.kind === "header" ? `group:${item.groupId}` : item.entry.key;
    },
    [displayItems],
  );

  const rowVirtualizer = useVirtualizer({
    count: displayItems.length,
    getScrollElement: () => listElement,
    estimateSize: (index) =>
      displayItems[index]?.kind === "header" ? GROUP_HEADER_HEIGHT : ROW_HEIGHT,
    getItemKey: itemKey,
    overscan: 8,
  });

  const virtualItems = rowVirtualizer.getVirtualItems();
  const lastVisibleIndex = virtualItems[virtualItems.length - 1]?.index ?? -1;

  useEffect(() => {
    if (scope === "library") return;
    if (!catalog.hasMore || catalog.isLoading || catalog.isLoadingMore) return;
    if (lastVisibleIndex < rows.length - 6) return;
    catalog.loadMore();
  }, [scope, catalog, lastVisibleIndex, rows.length]);

  const scopeSignature = `${scope}|${projectType}|${query}|${catalogSort}|${catalogFilters.join(",")}|${librarySort}|${libraryFacets.join(",")}|${libraryCategories.join(",")}|${hideLibraries}`;

  useEffect(() => {
    setActiveIndex(-1);
    listElement?.scrollTo({ top: 0 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scopeSignature]);

  const membershipSignature = `${query}|${libraryFacets.join(",")}|${libraryCategories.join(",")}|${hideLibraries}`;

  useEffect(() => {
    setSelection((prev) => (prev.size === 0 ? prev : new Set()));
  }, [membershipSignature]);

  const pendingLinkRef = useRef<ContentEntry | null>(null);

  useEffect(() => {
    setSelection(new Set());
    detailRequestRef.current += 1;
    setDetail(null);
    setDetailStack([]);
  }, [scope, projectType]);

  useEffect(() => {
    const pending = pendingLinkRef.current;
    if (!pending) return;
    pendingLinkRef.current = null;
    void loadDetail(pending, false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scope, projectType]);

  const closeDetail = useCallback(() => {
    detailRequestRef.current += 1;
    setDetail(null);
    setDetailStack([]);
  }, []);

  const loadDetail = useCallback(
    async (entry: ContentEntry, keepStack: boolean) => {
      const requestId = ++detailRequestRef.current;

      if (!keepStack) setDetailStack([]);

      setDetail({
        entry,
        project: entry.project,
        versions: [],
        selectedVersionId: null,
        isLoading: true,
        error: false,
        depsError: false,
      });

      if (
        entry.provider === Provider.LOCAL ||
        entry.provider === Provider.OTHER
      ) {
        const versions = entry.installed ? toModVersion(entry.installed) : [];
        setDetail({
          entry,
          project: entry.project,
          versions,
          selectedVersionId: versions[0]?.id ?? null,
          isLoading: false,
          error: versions.length === 0,
          depsError: false,
        });
        return;
      }

      const detailLoaders: (Loader | undefined)[] =
        !entry.installed && browseLoaders
          ? projectLoaderOrder(entry.project?.loaders, loader, browseLoaders)
          : [entry.installed?.loader ?? browseLoader];
      const versionsFor = (target: Loader | undefined) =>
        api.modManager
          .getVersions(entry.provider, entry.id, {
            loader: target,
            version: version?.id,
            projectType: entry.projectType,
            modUrl: entry.url,
          })
          .catch(ignoreFailure)
          .then((list) => list ?? []);
      const firstVersions = async () => {
        for (const target of detailLoaders) {
          const list = await versionsFor(target);
          if (list.length > 0) return { list, target };
        }
        return { list: [], target: detailLoaders[0] };
      };

      const [{ list: versions, target: detailLoader }, info] = await Promise.all([
        firstVersions(),
        api.modManager
          .getProject(entry.provider, entry.id)
          .catch(ignoreFailure)
          .then((project) => project ?? null),
      ]);

      if (requestId !== detailRequestRef.current) return;

      const installedVersion = entry.installed?.version;
      const resolved =
        versions.length === 0 && installedVersion
          ? toModVersion(entry.installed!)
          : versions;

      if (resolved.length === 0) {
        setDetail({
          entry,
          project: info
            ? { ...(entry.project ?? info), ...info }
            : entry.project,
          versions: [],
          selectedVersionId: null,
          isLoading: false,
          error: true,
          depsError: false,
        });
        return;
      }

      const installedIdx = installedVersion
        ? resolved.findIndex((item) => item.id === installedVersion.id)
        : -1;
      const selected = resolved[installedIdx === -1 ? 0 : installedIdx];

      setDetail({
        entry,
        project: info ? { ...(entry.project ?? info), ...info } : entry.project,
        versions: resolved,
        selectedVersionId: selected?.id ?? null,
        isLoading: false,
        error: false,
        depsError: false,
        loader: detailLoader,
      });

      if (selected && selected.dependencies.length > 0 && !isModpacks) {
        const needsResolve = selected.dependencies.every((dep) => !dep.project);
        if (!needsResolve) return;

        const dependencies = await api.modManager
          .getDependencies(entry.provider, entry.id, selected.dependencies)
          .catch(ignoreFailure)
          .then((value) => value ?? null);

        if (requestId !== detailRequestRef.current) return;

        const depsFailed = dependencies === null;

        setDetail((prev) =>
          prev && prev.entry.key === entry.key
            ? {
                ...prev,
                depsError: depsFailed,
                versions: dependencies
                  ? prev.versions.map((item) =>
                      item.id === selected.id
                        ? { ...item, dependencies }
                        : item,
                    )
                  : prev.versions,
              }
            : prev,
        );
      }
    },
    [browseLoader, browseLoaders, isModpacks, loader, version?.id],
  );

  const openDetail = useCallback(
    (entry: ContentEntry) => {
      void loadDetail(entry, false);
    },
    [loadDetail],
  );

  const selectDetailVersion = useCallback(
    async (next: ModVersion) => {
      const current = detail;
      if (!current) return;

      setDetail({ ...current, selectedVersionId: next.id, depsError: false });

      if (isModpacks) return;
      if (next.dependencies.length === 0) return;
      if (next.dependencies.some((dep) => dep.project)) return;

      const requestId = detailRequestRef.current;
      const dependencies = await api.modManager
        .getDependencies(
          current.entry.provider,
          current.entry.id,
          next.dependencies,
        )
        .catch(ignoreFailure)
        .then((value) => value ?? null);

      if (requestId !== detailRequestRef.current) return;

      const depsFailed = dependencies === null;

      setDetail((prev) =>
        prev && prev.entry.key === current.entry.key
          ? {
              ...prev,
              depsError: depsFailed,
              versions: dependencies
                ? prev.versions.map((item) =>
                    item.id === next.id ? { ...item, dependencies } : item,
                  )
                : prev.versions,
            }
          : prev,
      );
    },
    [detail, isModpacks],
  );

  const rememberRemoved = useCallback(
    (project: ILocalProject) => {
      setPendingRemoved((prev) =>
        prev.some((item) => isSameLocalProject(item, project))
          ? prev
          : [...prev, project],
      );
    },
    [setPendingRemoved],
  );

  const forgetRemoved = useCallback(
    (project: ILocalProject) => {
      setPendingRemoved((prev) =>
        prev.filter((item) => !isSameLocalProject(item, project)),
      );
    },
    [setPendingRemoved],
  );

  const latestModsRef = useLatestRef(mods);

  const unresolvedDepsRef = useRef(false);
  const skippedDepsRef = useRef(false);

  const requestVersions = useCallback(
    (project: IProject, target: Loader) =>
      api.modManager
        .getVersions(project.provider, project.id, {
          loader: target,
          version: version?.id,
          projectType: project.projectType,
          modUrl: project.url,
        })
        .catch(ignoreFailure)
        .then((list) => list ?? []),
    [version?.id],
  );

  const makeFetchers = useCallback(
    (installOverride: Loader | undefined) => ({
      pickVersion: ornitheGuard?.pick,
      fetchVersions: async (project: IProject) => {
        const request = (target: Loader) => requestVersions(project, target);

        const primary =
          project.projectType === ProjectType.PLUGIN && server
            ? (server.core as unknown as Loader)
            : installOverride || loader || "vanilla";
        const versions = await request(primary);
        const fallback = sharedTagLoader(loader, primary, project.projectType);
        return versions.length > 0 || !fallback ? versions : request(fallback);
      },
      fetchDependencies: async (
        project: IProject,
        deps: IVersionDependency[],
      ) => {
        const resolved = await api.modManager
          .getDependencies(project.provider, project.id, deps)
          .catch(ignoreFailure)
          .then((value) => value ?? null);

        if (!resolved) {
          unresolvedDepsRef.current = true;
          return [];
        }

        const resolvedIds = new Set(resolved.map((item) => item.projectId));
        if (
          deps.some(
            (dep) =>
              dep.relationType === DependencyType.REQUIRED &&
              !resolvedIds.has(dep.projectId),
          )
        ) {
          unresolvedDepsRef.current = true;
        }

        return resolved;
      },
    }),
    [loader, ornitheGuard, requestVersions, server],
  );

  const fetchers = useMemo(
    () => makeFetchers(overrideLoader),
    [makeFetchers, overrideLoader],
  );

  const resolveInstallLoader = useCallback(
    async (
      project: IProject,
      detailLoader: Loader | undefined,
    ): Promise<Loader | undefined> => {
      if (!browseLoaders) return overrideLoader;
      if (detailLoader) return detailLoader === loader ? undefined : detailLoader;
      for (const target of projectLoaderOrder(
        project.loaders,
        loader,
        browseLoaders,
      )) {
        const versions = await requestVersions(project, target);
        if (versions.length > 0) return target === loader ? undefined : target;
      }
      return undefined;
    },
    [browseLoaders, loader, overrideLoader, requestVersions],
  );

  const installProject = useCallback(
    async (entry: ContentEntry, explicit?: ModVersion) => {
      if (!version) return;
      if (isLocked(entry.projectType)) {
        warnLocked(entry.projectType);
        return;
      }

      setBusyKey(entry.key);
      setIsBusy(true);
      unresolvedDepsRef.current = false;
      skippedDepsRef.current = false;

      try {
        const base =
          detail?.entry.key === entry.key
            ? (detail.project ?? entry.project)
            : entry.project;
        const source: IProject = {
          ...(base ?? {
            id: entry.id,
            title: entry.title,
            description: entry.description,
            projectType: entry.projectType,
            iconUrl: entry.iconUrl,
            url: entry.url,
            provider: entry.provider,
            versions: [],
            gallery: [],
            body: "",
          }),
          id: entry.id,
          provider: entry.provider,
          projectType: entry.projectType,
          title: entry.title,
          iconUrl: entry.iconUrl,
          url: entry.url,
        };

        const installOverride = await resolveInstallLoader(
          source,
          detail?.entry.key === entry.key ? detail.loader : undefined,
        );
        const installFetchers =
          installOverride === overrideLoader
            ? fetchers
            : makeFetchers(installOverride);

        const added: ILocalProject[] = [];
        const missingDependencies: IProject[] = [];
        let next = [...mods];

        if (explicit) {
          const currentKey = installedKey(entry);
          const installLoader = installOverride ?? entry.installed?.loader;
          const local = toLocalProject(source, explicit, {
            disabled:
              fileStates.disabled.has(entry.key) ||
              fileStates.disabled.has(currentKey) ||
              entry.markedDisabled,
            loader: installLoader,
          });
          if (entry.installed?.pinned) local.pinned = true;
          if (!entry.installed || entry.installed.standalone)
            local.standalone = true;
          const ownIndex = next.findIndex(
            (item) => entryKey(item.provider, item.id) === entry.key,
          );
          const installedIndex =
            ownIndex !== -1
              ? ownIndex
              : next.findIndex(
                  (item) => entryKey(item.provider, item.id) === currentKey,
                );
          const index =
            installedIndex !== -1
              ? installedIndex
              : next.findIndex((item) => sharesFile(item, local));
          if (index === -1) next.push(local);
          else next.splice(index, 1, local);
          added.push(local);

          const required = (explicit.dependencies ?? []).filter(
            (dep) => dep.relationType === DependencyType.REQUIRED,
          );
          if (required.some((dep) => !dep.project)) {
            unresolvedDepsRef.current = true;
          }

          const uninstalled = required.filter(
            (dep) =>
              dep.project &&
              !findInstalledProject(buildInstalledIndex(next), dep.project),
          );
          const skipDependencies = skipsDependencies(loader, installLoader);
          if (skipDependencies && uninstalled.length > 0) {
            skippedDepsRef.current = true;
          }
          const missing = skipDependencies ? [] : uninstalled;

          for (const dep of missing) {
            if (!dep.project) continue;
            const plan = await planQuickInstall(dep.project, next, fetchers, {
              requiredBy: explicit,
              channel: effectiveChannel,
            });
            missingDependencies.push(...plan.missingDependencies);
            next = [...next, ...plan.added];
            added.push(...plan.added);
          }
        } else {
          const plan = await planQuickInstall(
            source,
            next,
            installFetchers,
            installOverride
              ? {
                  loader: installOverride,
                  dependencies: !skipsDependencies(loader, installOverride),
                  channel: effectiveChannel,
                  standalone: true,
                }
              : { channel: effectiveChannel, standalone: true },
          );
          if (plan.skippedDependencies) skippedDepsRef.current = true;
          missingDependencies.push(...plan.missingDependencies);

          if (plan.added.length === 0) {
            if (plan.rootMissingVersion) {
              showFailureToast(t("modManager.notFoundMod"), undefined, {
                channels: ["modManager:", "service:"],
                fallbackDescription: t("modManager.notFoundModReason"),
              });
            } else {
              toast.warning(t("modManager.alreadyInstalled"));
            }
            return;
          }

          next = [...next, ...plan.added];
          added.push(...plan.added);
        }

        for (const item of added) forgetRemoved(item);

        const isUpdate = Boolean(explicit && entry.installed);
        countFeature(isUpdate ? "mods.installVersion" : "mods.install");
        const refetch =
          instancePath && !skippedDepsRef.current
            ? await requiredWithoutFile(instancePath, next, added)
            : [];
        const dependencies = [...added.slice(1), ...refetch];
        const notes = [
          dependencies.length > 0
            ? t("modManager.done.withDependencies", {
                names: listTitles(dependencies),
              })
            : "",
          skippedDepsRef.current
            ? t("modManager.dependenciesSkipped")
            : unresolvedDepsRef.current
              ? t("modManager.dependenciesUnresolved")
              : "",
          missingDependencies.length > 0
            ? t("modManager.dependenciesMissing", {
                names: [
                  ...new Set(missingDependencies.map((project) => project.title)),
                ].join(", "),
                title: entry.title,
              })
            : "",
        ].filter(Boolean);

        void commitMods(next, {
          ...doneTitle(
            isUpdate ? "updated" : "installed",
            added.slice(0, 1),
          ),
          description: notes[0],
          details: notes.slice(1).join("\n") || undefined,
          tone:
            skippedDepsRef.current ||
            unresolvedDepsRef.current ||
            missingDependencies.length > 0
              ? "warning"
              : "success",
          failTitle: t(
            isUpdate ? "modManager.failed.update" : "modManager.failed.install",
          ),
          refetch,
          downloadReasons: Object.fromEntries(
            [...added, ...refetch].map((item, index) => [
              item.id,
              index > 0 ? "dependency" : isUpdate ? "update" : "standalone",
            ]),
          ),
        });

        if (detail?.entry.key === entry.key && explicit) {
          setDetail((prev) =>
            prev ? { ...prev, selectedVersionId: explicit.id } : prev,
          );
        }
      } catch (error) {
        showFailureToast(t("modManager.notFoundMod"), error, {
          channels: ["modManager:", "service:"],
          fallbackDescription: t("modManager.notFoundModReason"),
        });
      } finally {
        setBusyKey(null);
        setIsBusy(false);
      }
    },
    [
      commitMods,
      detail,
      doneTitle,
      effectiveChannel,
      fetchers,
      fileStates.disabled,
      forgetRemoved,
      instancePath,
      isLocked,
      makeFetchers,
      mods,
      loader,
      overrideLoader,
      resolveInstallLoader,
      t,
      version,
      warnLocked,
    ],
  );

  const fetchMissing = useCallback(
    (targets: ContentEntry[]) => {
      if (!canEdit || targets.some((entry) => isLocked(entry.projectType)))
        return;
      const keys = new Set(targets.map(installedKey));
      const items = mods.filter((item) =>
        keys.has(entryKey(item.provider, item.id)),
      );
      if (items.length === 0) return;

      countFeature("mods.install");
      void commitMods(mods, {
        ...doneTitle("installed", items),
        failTitle: t("modManager.failed.install"),
        refetch: items,
        undo: false,
        downloadReasons: Object.fromEntries(
          items.map((item) => [item.id, "standalone"]),
        ),
      });
    },
    [canEdit, commitMods, doneTitle, isLocked, mods, t],
  );

  const applyDeletion = useCallback(
    (
      targets: ContentEntry[],
      mode: "selected" | "dependencies",
      dependencyIndex = localDependencies,
      dependents: ILocalProject[] = [],
    ) => {
      if (
        !canEdit ||
        isBusy ||
        targets.some((entry) => isLocked(entry.projectType))
      )
        return;
      const targetKeys = new Set(targets.map((entry) => entry.key));
      const installed = mods.filter((item) =>
        targetKeys.has(entryKey(item.provider, item.id)),
      );
      const plan = planDeletion(mods, installed, {
        removeDependencies: mode !== "selected",
        localDependencies: dependencyIndex,
      });
      if (mode !== "selected" && plan.blockers.length > 0) return;
      const keys = new Set(
        plan.remove.map((item) => entryKey(item.provider, item.id)),
      );
      if (keys.size === 0) return;
      for (const item of plan.remove) rememberRemoved(item);

      const extras = plan.remove.filter(
        (item) => !targetKeys.has(entryKey(item.provider, item.id)),
      );
      void commitMods(
        mods.filter((item) => !keys.has(entryKey(item.provider, item.id))),
        {
          ...doneTitle("removed", plan.remove),
          description:
            dependents.length > 0
              ? t("modManager.deletedBreaksDependents", {
                  names: listTitles(dependents),
                })
              : extras.length > 0
                ? t("modManager.deletedWithDependencies", {
                    names: listTitles(extras),
                  })
                : undefined,
          tone: dependents.length > 0 ? "warning" : "success",
          failTitle: t("modManager.failed.remove"),
        },
      );
    },
    [
      canEdit,
      commitMods,
      doneTitle,
      isBusy,
      isLocked,
      localDependencies,
      mods,
      rememberRemoved,
      t,
    ],
  );

  const removeEntries = useCallback(
    async (requested: ContentEntry[]) => {
      const targets = requested.map(installedEntry);
      if (
        !canEdit ||
        isBusy ||
        checkingDeletionRef.current ||
        targets.some((entry) => isLocked(entry.projectType))
      )
        return;
      checkingDeletionRef.current = true;
      const request = ++deletionRequestRef.current;
      setIsBusy(true);
      try {
        const index =
          instancePath &&
          targets.some((entry) => entry.projectType === ProjectType.MOD)
            ? await api.modManager.localDependencies(instancePath)
            : undefined;
        if (request !== deletionRequestRef.current) return;
        if (instancePath && index)
          setLocalDependencyScan({ path: instancePath, index });
        const targetKeys = new Set(targets.map((entry) => entry.key));
        const installed = mods.filter((item) =>
          targetKeys.has(entryKey(item.provider, item.id)),
        );
        const plan = planDeletion(mods, installed, {
          localDependencies: index,
        });
        if (plan.blockers.length > 0) {
          applyDeletion(targets, "selected", index, plan.blockers);
          return;
        }
        applyDeletion(targets, "dependencies", index);
      } catch (error) {
        showFailureToast(t("modManager.deleteTitle"), error, {
          channels: ["modManager:localDependencies"],
        });
      } finally {
        checkingDeletionRef.current = false;
        setIsBusy(false);
      }
    },
    [applyDeletion, canEdit, instancePath, isBusy, isLocked, mods, t],
  );

  const canFindCulprit =
    scope === "library" &&
    projectType === ProjectType.MOD &&
    canEdit &&
    !isModpacks &&
    !!instancePath &&
    (typeCounts.get(ProjectType.MOD) ?? 0) > 0;

  const openBisect = useCallback(
    (entries?: ContentEntry[]) => {
      if (!instancePath || !selectedVersion) return;
      const files = (entries ?? []).flatMap((entry) =>
        (entry.installed?.version?.files ?? [])
          .map((file) => String(file.filename ?? "").replace(/\.disabled$/i, ""))
          .filter(Boolean),
      );
      if (!isBisecting && files.length > 0)
        getDefaultStore().set(bisectSetupAtom, {
          versionPath: instancePath,
          candidates: files,
        });
      setSelection(new Set());
      navigate({
        name: "instance",
        id: instanceKey(selectedVersion),
        tab: "bisect",
      });
    },
    [instancePath, isBisecting, selectedVersion],
  );

  const keepOneVersion = useCallback(
    async (extras: string[]) => {
      if (!instancePath || extras.length === 0 || isLocked(ProjectType.MOD))
        return;
      setIsBusy(true);
      try {
        const moved = await api.modManager.trashFiles(
          instancePath,
          ProjectType.MOD,
          extras,
        );
        const movedNames = new Set(moved.map((name) => name.toLowerCase()));
        const removed = mods.filter(
          (mod) =>
            mod.projectType === ProjectType.MOD &&
            (mod.version?.files.length ?? 0) > 0 &&
            mod.version!.files.every((file) =>
              movedNames.has(
                String(file.filename ?? "")
                  .replace(/\.disabled$/i, "")
                  .toLowerCase(),
              ),
            ),
        );
        if (moved.length > 0) {
          countFeature("mods.keepOneVersion");
          const title = t("modManager.conflict.done", { count: moved.length });
          const description = t("modManager.conflict.doneHint");
          if (removed.length > 0)
            await commitMods(
              mods.filter((mod) => !removed.includes(mod)),
              {
                title,
                description,
                failTitle: t("modManager.conflict.failed"),
                sync: false,
                undo: false,
              },
            );
          else toast.success(title, { description });
        }
        if (moved.length < extras.length)
          showFailureToast(t("modManager.conflict.failed"), undefined, {
            channels: ["modManager:trashFiles"],
          });
      } catch (error) {
        showFailureToast(t("modManager.conflict.failed"), error, {
          channels: ["modManager:trashFiles"],
        });
      } finally {
        await forgetModFiles(instancePath, ProjectType.MOD);
        setFileRevision((value) => value + 1);
        setIsBusy(false);
      }
    },
    [commitMods, instancePath, isLocked, mods, t],
  );

  const removeDuplicateRecords = useCallback(
    (targets: ContentEntry[]) => {
      const keys = new Set(targets.map((entry) => entry.key));
      const removed = mods.filter((item) =>
        keys.has(entryKey(item.provider, item.id)),
      );
      if (removed.length === 0) return;

      countFeature("mods.removeDuplicates");
      for (const item of removed) rememberRemoved(item);
      void commitMods(
        mods.filter((item) => !keys.has(entryKey(item.provider, item.id))),
        {
          ...doneTitle("removed", removed),
          failTitle: t("modManager.failed.remove"),
        },
      );
    },
    [commitMods, doneTitle, mods, rememberRemoved, t],
  );

  const setPinnedFor = useCallback(
    (targets: ContentEntry[], pinned: boolean) => {
      const keys = new Set(
        targets
          .filter(
            (entry) => entry.installed && isCheckableProject(entry.installed),
          )
          .map((entry) => entry.key),
      );
      if (keys.size === 0) return;
      if (pinned) countFeature("mods.pin");

      void commitMods(
        mods.map((item) => {
          if (!keys.has(entryKey(item.provider, item.id))) return item;
          const next = { ...item };
          if (pinned) next.pinned = true;
          else delete next.pinned;
          return next;
        }),
        {
          title: t(
            pinned ? "modManager.pinnedDone" : "modManager.unpinnedDone",
            { count: keys.size },
          ),
          failTitle: t("modManager.failed.change"),
          sync: false,
        },
      );
    },
    [commitMods, mods, t],
  );

  const applyUpdateFor = useCallback(
    (keys: string[]) => {
      const updates = new Map<string, ModVersion>();
      for (const key of keys) {
        const latest = updateCheck.latest.get(key);
        if (latest) updates.set(key, latest);
      }

      if (updates.size === 0) {
        toast.info(t("modManager.noAvailableUpdates"));
        return;
      }

      countFeature(updates.size > 1 ? "mods.updateAll" : "mods.update");
      const result = applyUpdates(mods, updates, fileStates.disabled);
      if ([...updateCheck.updatable].every((key) => updates.has(key))) {
        setLibraryFacets((prev) => prev.filter((facet) => facet !== "update"));
      }
      void commitMods(result.mods, {
        ...doneTitle(
          "updated",
          result.mods.filter((item) =>
            updates.has(entryKey(item.provider, item.id)),
          ),
        ),
        failTitle: t("modManager.failed.update"),
        downloadReasons: Object.fromEntries(
          [...updates.keys()].map((key) => [
            key.slice(key.indexOf(":") + 1),
            "update",
          ]),
        ),
      });
    },
    [
      commitMods,
      doneTitle,
      fileStates.disabled,
      mods,
      t,
      updateCheck.latest,
      updateCheck.updatable,
    ],
  );

  const fileStatesRef = useLatestRef(fileStates);
  const setEnabledForRef = useRef<
    (entries: ContentEntry[], enabled: boolean, isUndo?: boolean) => Promise<void>
  >(async () => undefined);

  const libraryEntriesRef = useLatestRef(libraryEntries);

  const [relationsScanning, setRelationsScanning] = useState(false);
  const relationsTriedRef = useRef<string | null>(null);
  const loadRelations = useCallback(() => {
    if (!instancePath || localDependencies || relationsScanning) return;
    if (relationsTriedRef.current === instancePath) return;
    const path = instancePath;
    relationsTriedRef.current = path;
    setRelationsScanning(true);
    void api.modManager
      .localDependencies(path)
      .catch(ignoreFailure)
      .then((index) => {
        if (index) setLocalDependencyScan({ path, index });
      })
      .finally(() => setRelationsScanning(false));
  }, [instancePath, localDependencies, relationsScanning]);

  const detailInstalled = isModpacks
    ? null
    : (detail?.entry.installed ?? null);
  const detailRelations = useMemo(
    () =>
      detailInstalled
        ? modRelations(mods, detailInstalled, localDependencies)
        : null,
    [detailInstalled, localDependencies, mods],
  );

  const openInstalled = useCallback(
    (mod: ILocalProject) => {
      const key = entryKey(mod.provider, mod.id);
      const target = libraryEntriesRef.current.find((entry) => entry.key === key);
      const current = detail?.entry;
      if (!target) return;
      if (current) setDetailStack((prev) => [...prev, current]);
      void loadDetail(target, true);
    },
    [detail?.entry, libraryEntriesRef, loadDetail],
  );

  const setEnabledFor = useCallback(
    async (entriesToSet: ContentEntry[], enabled: boolean, isUndo = false) => {
      const requested = entriesToSet.map(installedEntry);
      if (
        !instancePath ||
        requested.some((entry) => isLocked(entry.projectType))
      )
        return;

      const disabledNow = fileStatesRef.current.disabled;
      const changed = new Set<string>();
      let failure: unknown = null;
      let entries = requested;
      let dependents: ILocalProject[] = [];

      setIsBusy(true);
      if (requested.length === 1) setBusyKey(requested[0].key);

      if (
        !isUndo &&
        requested.some((entry) => entry.projectType === ProjectType.MOD)
      ) {
        const index =
          (await api.modManager
            .localDependencies(instancePath)
            .catch(ignoreFailure)) ?? undefined;
        if (index) setLocalDependencyScan({ path: instancePath, index });
        const current = latestModsRef.current;
        const requestedKeys = new Set(requested.map((entry) => entry.key));
        const targets = current.filter((mod) =>
          requestedKeys.has(entryKey(mod.provider, mod.id)),
        );
        const plan = enabled
          ? {
              toggle: planEnable(current, targets, disabledNow, index),
              dependents: [],
            }
          : planDisable(current, targets, disabledNow, index);
        const cascadeKeys = new Set(
          plan.toggle
            .map((mod) => entryKey(mod.provider, mod.id))
            .filter((key) => !requestedKeys.has(key)),
        );
        entries = [
          ...requested,
          ...libraryEntriesRef.current.filter(
            (entry) => cascadeKeys.has(entry.key) && entry.fileName,
          ),
        ];
        dependents = plan.dependents;
      }

      for (const entry of entries) {
        if (!entry.fileName) continue;
        if (!isUndo && disabledNow.has(entry.key) === !enabled) continue;

        try {
          await toggleModFile(
            instancePath,
            entry.projectType,
            entry.fileName,
            !enabled,
          );
          changed.add(entry.key);
        } catch (error) {
          failure = error;
        }
      }

      if (changed.size > 0) {
        const current = latestModsRef.current;
        const toggled = current.filter((mod) =>
          changed.has(entryKey(mod.provider, mod.id)),
        );
        const changedEntries = entries.filter((entry) => changed.has(entry.key));
        const requestedKeys = new Set(requested.map((entry) => entry.key));
        const cascaded = toggled.filter(
          (mod) => !requestedKeys.has(entryKey(mod.provider, mod.id)),
        );

        setFileRevision((value) => value + 1);
        void commitMods(
          current.map((mod) => {
            const key = entryKey(mod.provider, mod.id);
            if (!mod.version || !changed.has(key)) return mod;

            return {
              ...mod,
              version: {
                ...mod.version,
                files: mod.version.files.map((file) => ({
                  ...file,
                  disabled: !enabled,
                })),
              },
            };
          }),
          {
            ...doneTitle(
              enabled ? "enabled" : "disabled",
              toggled.filter((mod) =>
                requestedKeys.has(entryKey(mod.provider, mod.id)),
              ),
            ),
            description:
              dependents.length > 0
                ? t("modManager.disabledBreaksDependents", {
                    names: listTitles(dependents),
                  })
                : cascaded.length > 0
                  ? t(
                      enabled
                        ? "modManager.enabledWithDependencies"
                        : "modManager.disabledWithDependencies",
                      { names: listTitles(cascaded) },
                    )
                  : undefined,
            tone: dependents.length > 0 ? "warning" : "success",
            failTitle: t("modManager.failed.change"),
            sync: false,
            undo: isUndo
              ? false
              : () =>
                  setEnabledForRef.current(changedEntries, !enabled, true),
          },
        );
      }

      if (failure) {
        showFailureToast(t("modManager.toggleError"), failure, {
          channels: ["fs:rename"],
          fallbackDescription: t("modManager.toggleErrorHint"),
        });
      }

      setBusyKey(null);
      setIsBusy(false);
    },
    [
      commitMods,
      doneTitle,
      fileStatesRef,
      instancePath,
      isLocked,
      latestModsRef,
      libraryEntriesRef,
      t,
    ],
  );
  setEnabledForRef.current = setEnabledFor;

  const restoreEntry = useCallback(
    (entry: ContentEntry) => {
      if (!entry.installed) return;
      forgetRemoved(entry.installed);
      void commitMods([...mods, entry.installed], {
        ...doneTitle("restored", [entry.installed]),
        failTitle: t("modManager.failed.install"),
        restoreFromTrash: true,
      });
    },
    [commitMods, doneTitle, forgetRemoved, mods, t],
  );

  const readLocalFiles = useCallback(
    async (
      filePaths: string[],
      source?: {
        names?: Map<string, string>;
        deletedAt?: Map<string, number | null>;
        reasons?: Map<string, TrashEntry["reason"]>;
        mode?: ImportMode;
      },
    ) => {
      if (lockedHint) {
        warnLocked(projectType);
        return;
      }

      const names = source?.names;

      setImportMode(source?.mode ?? "import");
      setIsBusy(true);
      setImportProgress(1);

      const collected: IAddedLocalProject[] = [];

      try {
        const infos = await mapWithConcurrency(
          filePaths,
          LOCAL_IMPORT_CONCURRENCY,
          (filePath) =>
            api.modManager
              .checkLocalMod(filePath)
              .catch(ignoreFailure)
              .then((info) => info ?? null),
          (done) =>
            setImportProgress(
              Math.max(1, Math.round((done / filePaths.length) * 100)),
            ),
        );

        for (const [index, filePath] of filePaths.entries()) {
          const info = infos[index];
          const deletedAt = source?.deletedAt?.get(filePath) ?? null;
          const deletedReason = source?.reasons?.get(filePath);
          const displayName =
            names?.get(filePath) ??
            info?.filename ??
            (await api.path.basename(filePath));

          const built = info
            ? buildImportEntry({
                info,
                displayName,
                projectType,
                installed: mods,
                collected,
                deletedAt,
                fileUrl: toFileUrl(info.path),
              })
            : buildInvalidEntry({ displayName, projectType, deletedAt });
          collected.push(deletedReason ? { ...built, deletedReason } : built);
        }
      } catch (error) {
        showFailureToast(t("modManager.invalidMod"), error, {
          channels: ["modManager:checkLocalMod"],
        });
        return;
      } finally {
        setImportProgress(0);
        setIsBusy(false);
      }

      const elsewhere = collected.filter(
        (item) =>
          item.status !== "invalid" &&
          WORLDS_TAB_TYPES.has(item.project.projectType),
      );
      const kept = collected.filter((item) => !elsewhere.includes(item));

      if (elsewhere.length > 0) {
        toast.info(t("modManager.worldsTabFiles"), {
          description: t("modManager.worldsTabFilesHint"),
          action: onOpenWorlds
            ? { label: t("modManager.openWorlds"), onClick: onOpenWorlds }
            : undefined,
        });
      }

      if (kept.length === 0) {
        if (elsewhere.length === 0) toast.warning(t("modManager.invalidMod"));
        return;
      }

      setImporting(kept);
      setIsImportOpen(true);
    },
    [lockedHint, mods, onOpenWorlds, projectType, t, warnLocked],
  );

  const canUseTrash =
    scope === "library" && canEdit && !isModpacks && Boolean(instancePath);

  useEffect(() => {
    if (!canUseTrash || !instancePath) {
      setTrashEntries([]);
      return;
    }

    let cancelled = false;

    void listTrash(instancePath).then((entries) => {
      knownTrash.set(instancePath, entries);
      if (!cancelled) setTrashEntries(entries);
    });

    return () => {
      cancelled = true;
    };
  }, [canUseTrash, instancePath, fileRevision]);

  useEffect(() => {
    if (!canUseTrash || !instancePath) {
      setFolderState(null);
      return;
    }

    let cancelled = false;

    void Promise.all([
      listModFiles(instancePath, projectType),
      api.modManager
        .managedFiles(instancePath)
        .catch(ignoreFailure)
        .then((managed) => managed ?? null),
    ]).then(([listing, managed]) => {
      const next = { projectType, listing, managed };
      knownFolderStates.set(`${instancePath}|${projectType}`, next);
      if (!cancelled) setFolderState(next);
    });

    return () => {
      cancelled = true;
    };
  }, [canUseTrash, instancePath, projectType, fileRevision]);

  const watchesFolder = canEdit && !isModpacks;

  useEffect(() => {
    if (!watchesFolder || !instancePath) return;

    const onFocus = () => {
      forgetAllModFiles(instancePath);
      setFileRevision((value) => value + 1);
    };

    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [watchesFolder, instancePath]);

  const foreignFiles = useMemo(() => {
    if (!folderState || folderState.projectType !== projectType) return [];

    return findForeignFiles({
      listing: folderState.listing,
      mods,
      pendingRemoved,
      projectType,
      managed: folderState.managed
        ? (folderState.managed[projectType] ?? [])
        : null,
    });
  }, [folderState, mods, pendingRemoved, projectType]);

  const identifiable = useMemo(
    () => libraryEntries.filter(isIdentifiable),
    [libraryEntries],
  );

  const identifyLocal = useCallback(
    async (onlyKeys?: ReadonlySet<string>) => {
      const targets = identifiable.filter(
        (entry) => !onlyKeys || onlyKeys.has(entry.key),
      );
      if (targets.length === 0 || isIdentifying) return;

      setIsIdentifying(true);
      countFeature("mods.identify");
      try {
        const folder = await folderNameForType(projectType);
        const requests = (
          await Promise.all(
            targets.map(async (entry) => {
              const file = entry.installed?.version?.files[0];
              if (!file) return null;

              const inFolder =
                instancePath && fileStates.present.has(entry.key)
                  ? await api.path.join(
                      instancePath,
                      folder,
                      fileStates.disabled.has(entry.key)
                        ? `${entry.fileName}.disabled`
                        : entry.fileName,
                    )
                  : "";
              const path =
                inFolder || file.localPath || getLocalPathFromFileUrl(file.url);
              if (!path) return null;

              return {
                key: entry.key,
                path,
                sha1: file.sha1 ?? "",
                projectType: entry.projectType,
                ...(version?.id ? { gameVersion: version.id } : {}),
              };
            }),
          )
        ).filter((request) => request !== null);

        const result = await api.modManager.identifyLocal(requests);

        if (result.matches.length === 0) {
          if (result.unavailable.length > 0) {
            showFailureToast(t("modManager.identifyFailed"), undefined, {
              channels: ["service:modrinth", "service:curseforge"],
            });
          } else {
            toast.info(t("modManager.identifyNone"), {
              description: t("modManager.identifyNoneHint"),
            });
          }
          return;
        }

        setIdentifyReport({
          matches: result.matches,
          fileNames: new Map(
            targets.map((entry) => [entry.key, entry.fileName]),
          ),
          total: requests.length,
          unavailable: result.unavailable,
        });
      } catch (error) {
        showFailureToast(t("modManager.identifyFailed"), error, {
          channels: ["modManager:identifyLocal"],
        });
      } finally {
        setIsIdentifying(false);
      }
    },
    [
      fileStates,
      identifiable,
      instancePath,
      isIdentifying,
      projectType,
      t,
      version?.id,
    ],
  );

  const linkLocal = useCallback(
    (matches: ILocalIdentifyMatch[]) => {
      const result = linkIdentified(
        mods,
        matches,
        fileStates.disabled,
        loader ?? undefined,
      );
      if (result.linked.length === 0) {
        toast.warning(t("modManager.alreadyInstalled"));
        return;
      }

      void commitMods(result.mods, {
        title: t("modManager.identifyLinked", { count: result.linked.length }),
        failTitle: t("modManager.failed.change"),
      });
    },
    [commitMods, fileStates.disabled, loader, mods, t],
  );

  const addForeignFiles = useCallback(async () => {
    if (!instancePath || foreignFiles.length === 0) return;

    const folder = await folderNameForType(projectType);
    const filePaths = await Promise.all(
      foreignFiles.map((name) => api.path.join(instancePath, folder, name)),
    );

    await readLocalFiles(filePaths);
  }, [foreignFiles, instancePath, projectType, readLocalFiles]);

  const trashForeignFiles = useCallback(async () => {
    if (!instancePath || foreignFiles.length === 0 || lockedHint) return;

    setIsBusy(true);
    try {
      const moved = await api.modManager.trashFiles(
        instancePath,
        projectType,
        foreignFiles,
      );

      if (moved.length > 0) {
        toast.success(t("modManager.foreignTrashed", { count: moved.length }));
      }
      if (moved.length < foreignFiles.length) {
        showFailureToast(t("modManager.foreignTrashFailed"), undefined, {
          channels: ["modManager:trashFiles"],
        });
      }
    } finally {
      await forgetModFiles(instancePath, projectType);
      setFileRevision((value) => value + 1);
      setIsBusy(false);
    }
  }, [foreignFiles, instancePath, lockedHint, projectType, t]);

  const restorableTrash = useMemo(() => {
    if (trashEntries.length === 0) return trashEntries;

    const known = new Set<string>();
    for (const mod of mods) {
      for (const file of mod.version?.files ?? []) {
        if (file.filename) known.add(file.filename.toLowerCase());
      }
    }

    return trashEntries.filter((entry) => !known.has(entry.name.toLowerCase()));
  }, [mods, trashEntries]);

  useEffect(() => {
    setTrashHiddenAt(instancePath ? readTrashHiddenAt(instancePath) : 0);
  }, [instancePath]);

  const latestTrashAt = useMemo(
    () =>
      restorableTrash.reduce(
        (latest, entry) => Math.max(latest, entry.deletedAt ?? 0),
        0,
      ),
    [restorableTrash],
  );
  const showTrashBar =
    canUseTrash &&
    restorableTrash.length > 0 &&
    (latestTrashAt === 0 || latestTrashAt > trashHiddenAt);

  const hideTrashBar = useCallback(() => {
    if (!instancePath) return;
    const at = latestTrashAt || Date.now();
    writeTrashHiddenAt(instancePath, at);
    setTrashHiddenAt(at);
  }, [instancePath, latestTrashAt]);

  const openTrashFolder = useCallback(async () => {
    if (!instancePath) return;
    try {
      await api.shell.openPath(await trashFolder(instancePath));
    } catch (error) {
      showFailureToast(t("modManager.trashOpenFailed"), error, {
        channels: ["shell:openPath"],
      });
    }
  }, [instancePath, t]);

  const clearTrash = useCallback(async () => {
    if (!instancePath || restorableTrash.length === 0) return;

    setIsBusy(true);
    try {
      const files = await trashPaths(instancePath, restorableTrash);
      const results = await Promise.all(
        files.map((file) => api.fs.rimraf(file.path).catch(ignoreFailure)),
      );
      const cleared = results.filter(Boolean).length;

      if (cleared < files.length) {
        toast.warning(t("modManager.trashClearFailed"), {
          description: t("modManager.trashClearFailedHint"),
        });
      } else {
        toast.success(t("modManager.trashCleared", { count: cleared }));
      }
    } finally {
      setIsBusy(false);
      setFileRevision((value) => value + 1);
    }
  }, [instancePath, restorableTrash, t]);

  const restoreTrash = useCallback(async () => {
    if (!instancePath || restorableTrash.length === 0) return;

    const files = await trashPaths(instancePath, restorableTrash);
    const byPath = new Map(files.map((file, index) => [file.path, index]));

    await readLocalFiles(
      files.map((file) => file.path),
      {
        names: new Map(files.map((file) => [file.path, file.name])),
        deletedAt: new Map(
          files.map((file) => [
            file.path,
            restorableTrash[byPath.get(file.path) ?? 0]?.deletedAt ?? null,
          ]),
        ),
        reasons: new Map(
          files.map((file) => [
            file.path,
            restorableTrash[byPath.get(file.path) ?? 0]?.reason,
          ]),
        ),
        mode: "restore",
      },
    );
  }, [instancePath, readLocalFiles, restorableTrash]);

  const dropFiles = useCallback(
    async (files: File[]) => {
      if (!canEdit) {
        toast.warning(t("modManager.dropReadOnlyTitle"), {
          description: t("modManager.dropReadOnlyHint"),
        });
        return;
      }

      const filePaths = files
        .map((file) => api.other.getPathForFile(file))
        .filter((filePath) => isImportableFileName(filePath));

      if (filePaths.length === 0) {
        toast.warning(t("modManager.invalidMod"));
        return;
      }

      await readLocalFiles(filePaths);
    },
    [canEdit, readLocalFiles, t],
  );

  const pickLocalFiles = useCallback(async () => {
    const filePaths = await api.other.openFileDialog(
      false,
      [{ name: "Mods", extensions: LOCAL_IMPORT_EXTENSIONS }],
      true,
    );
    if (!filePaths || filePaths.length === 0) return;
    await readLocalFiles(filePaths);
  }, [readLocalFiles]);

  const installModpack = useCallback(
    async (entry: ContentEntry, modVersion: ModVersion) => {
      const file = modVersion.files[0];
      if (!file) return;

      const detailProject = detail?.project ?? entry.project;
      if (!detailProject) return;

      setIsBusy(true);
      setBusyKey(entry.key);

      try {
        if (file.url.startsWith("blocked::")) {
          setBlockedMods([
            {
              fileName: file.filename,
              hash: file.sha1,
              url: file.url.replace("blocked::", ""),
              projectId: entry.id,
              fileId: Number(modVersion.id) || 0,
              modTitle: entry.title,
            },
          ]);
          return;
        }

        const temp = await api.path.join(paths.launcher, "temp");
        const archivePath = await api.path.join(temp, file.filename);
        const targetPath = await api.path.join(
          temp,
          await api.path.basename(
            file.filename,
            await api.path.extname(file.filename),
          ),
        );

        setModpackStage("download");
        await api.file.download(
          [
            {
              destination: archivePath,
              group: "mods",
              url: file.url,
              sha1: file.sha1,
              size: file.size,
            },
          ],
          settings.downloadLimit,
        );

        setModpackStage("extract");
        await withExtractProgress(archivePath, setExtractPercent, () =>
          api.fs.extractZip(archivePath, targetPath),
        );
        await api.fs.rimraf(archivePath);

        const modpack = await api.modManager.checkModpack(
          targetPath,
          detailProject,
          modVersion,
        );

        if (!modpack) {
          showFailureToast(t("modManager.notModpack"), undefined, {
            channels: ["modManager:checkModpack"],
            fallbackDescription: t("modManager.notModpackHint"),
          });
          return;
        }

        setModpack(modpack);
        onClose(modpack);
      } catch (error) {
        showFailureToast(t("modManager.notModpack"), error, {
          channels: ["modManager:checkModpack", "file:download"],
          fallbackDescription: t("modManager.notModpackHint"),
        });
      } finally {
        setModpackStage(null);
        setIsBusy(false);
        setBusyKey(null);
      }
    },
    [detail, onClose, paths.launcher, setModpack, settings.downloadLimit, t],
  );

  const translateDetail = useCallback(async () => {
    const current = detail;
    if (!current) return;

    const project = current.project;
    if (!project) return;
    countFeature("mods.translateDescription");

    const cacheKey = `${current.entry.key}|${lang}`;
    const cached = translationsRef.current.get(cacheKey);

    if (cached) {
      setDetail((prev) =>
        prev && prev.entry.key === current.entry.key && prev.project
          ? {
              ...prev,
              project: {
                ...prev.project,
                description: cached.description ?? prev.project.description,
                body: cached.body ?? prev.project.body,
              },
            }
          : prev,
      );
      return;
    }

    const token = account?.accessToken || "";
    const prompt = (text: string) => {
      const head = `Translate the following text to ${lang}, keep markdown formatting:\n\n`;
      return head + text.slice(0, AI_PROMPT_MAX_CHARS - head.length);
    };

    setIsTranslating(true);

    try {
      const [description, body] = await Promise.all([
        project.description
          ? api.backend.aiComplete(token, prompt(project.description))
          : undefined,
        project.body
          ? api.backend.aiComplete(token, prompt(project.body))
          : undefined,
      ]);

      if (!description && !body) {
        showFailureToast(t("modManager.translateError"), undefined, {
          channels: ["backend:aiComplete"],
        });
        return;
      }

      translationsRef.current.set(cacheKey, {
        description: description ?? undefined,
        body: body ?? undefined,
      });

      setDetail((prev) =>
        prev && prev.entry.key === current.entry.key && prev.project
          ? {
              ...prev,
              project: {
                ...prev.project,
                description: description || prev.project.description,
                body: body || prev.project.body,
              },
            }
          : prev,
      );
    } finally {
      setIsTranslating(false);
    }
  }, [account?.accessToken, detail, lang, t]);

  const canSelectRows = scope === "library" && canEdit && !isModpacks;

  const rowsRef = useLatestRef(rows);
  const selectionAnchorRef = useRef<string | null>(null);

  const selectRow = useCallback(
    (entry: ContentEntry, gesture: SelectionGesture) => {
      if (!canSelectRows) return;

      const order = rowsRef.current.map((item) => item.key);
      const anchor = selectionAnchorRef.current;
      selectionAnchorRef.current = nextSelectionAnchor(
        order,
        anchor,
        entry.key,
        gesture,
      );
      setSelection((prev) =>
        applySelectionGesture(prev, order, anchor, entry.key, gesture),
      );
    },
    [canSelectRows, rowsRef],
  );

  const [dragKeys, setDragKeys] = useState<string[] | null>(null);
  const selectionRef = useLatestRef(selection);

  const startRowDrag = useCallback(
    (entry: ContentEntry, event: DragEvent<HTMLDivElement>) => {
      const selected = selectionRef.current;
      const keys = selected.has(entry.key)
        ? rowsRef.current
            .filter((row) => selected.has(row.key))
            .map((row) => row.key)
        : [entry.key];
      const title = displayTitle(entry.title);
      startContentDrag(
        event,
        keys,
        keys.length > 1 ? `${title} +${keys.length - 1}` : title,
      );
      setDragKeys(keys);
    },
    [rowsRef, selectionRef],
  );

  const endRowDrag = useCallback(() => setDragKeys(null), []);

  useEffect(() => {
    if (!dragKeys) return;
    const clear = () => setDragKeys(null);
    document.addEventListener("dragend", clear);
    document.addEventListener("drop", clear);
    document.addEventListener("pointerdown", clear, true);
    return () => {
      document.removeEventListener("dragend", clear);
      document.removeEventListener("drop", clear);
      document.removeEventListener("pointerdown", clear, true);
    };
  }, [dragKeys]);

  const openRow = useCallback(
    (entry: ContentEntry) => {
      selectionAnchorRef.current = entry.key;
      openDetail(entry);
    },
    [openDetail],
  );

  const selectedEntries = useMemo(
    () => rows.filter((entry) => selection.has(entry.key)),
    [rows, selection],
  );

  const [setsDialog, setSetsDialog] = useState<ModSetsDialogMode | null>(null);
  const setsTarget =
    version?.id && loader
      ? { minecraftVersion: version.id, loader }
      : null;

  const openSets = useCallback(
    (kind: "save" | "apply" | "import", link?: string) => {
      setSetsDialog(
        kind === "apply"
          ? { kind: "apply" }
          : kind === "import"
            ? { kind: "import", link }
            : {
                kind: "save",
                mods,
                defaultName: instancePath ? api.path.basename(instancePath) : "",
              },
      );
    },
    [instancePath, mods],
  );

  const openPastedLink = useCallback(
    async (href: string) => {
      const text = href.trim();
      if (parseCollectionRef(text) && /^https?:/i.test(text)) {
        if (canEdit) openSets("import", text);
        return true;
      }

      const link = parseProjectLink(text);
      if (!link) return false;
      countFeature("mods.catalogLink");
      if (!isOnline) {
        toast.warning(t("modManager.linkOffline"), {
          description: t("errors.cause.offline"),
        });
        return true;
      }

      const project = await api.modManager
        .resolveLink(link.provider, link.ref, link.projectType)
        .catch(ignoreFailure);
      if (!project) {
        showFailureToast(t("modManager.linkNotFound"), undefined, {
          channels: ["modManager:resolveLink"],
          fallbackDescription: t("modManager.linkNotFoundHint"),
        });
        return true;
      }

      if (project.projectType === ProjectType.MODPACK) {
        openCatalogInstall({
          kind: "link",
          link: { provider: link.provider, target: "modpack", id: project.id },
        });
        return true;
      }

      if (WORLDS_TAB_TYPES.has(project.projectType)) {
        toast.info(
          t("modManager.worldsTabLink", {
            type: t(`modManager.projectTypes.${project.projectType}`),
          }),
          onOpenWorlds
            ? {
                action: {
                  label: t("modManager.openWorlds"),
                  onClick: onOpenWorlds,
                },
              }
            : undefined,
        );
        return true;
      }

      const target = project.provider as Scope;
      if (
        lockedHintFor(project.projectType) &&
        project.projectType === ProjectType.MOD
      ) {
        warnLocked(project.projectType);
        return true;
      }
      if (!canBrowse || !typesForScope(target).includes(project.projectType)) {
        toast.warning(t("modManager.linkWrongType"), {
          subject: t(`modManager.projectTypes.${project.projectType}`),
        });
        return true;
      }

      const entry = fromCatalogProject(project, findInstalled(project) ?? null);
      if (scope !== target || projectType !== project.projectType) {
        pendingLinkRef.current = entry;
        changeScope(target);
        setProjectType(project.projectType);
        return true;
      }
      setDetailStack([]);
      void loadDetail(entry, false);
      return true;
    },
    [
      canBrowse,
      canEdit,
      changeScope,
      findInstalled,
      isOnline,
      loadDetail,
      lockedHintFor,
      onOpenWorlds,
      openSets,
      projectType,
      scope,
      t,
      typesForScope,
      warnLocked,
    ],
  );

  useEffect(() => {
    const text = rawQuery.trim();
    if (!/^https?:\/\//i.test(text)) return;
    if (!parseProjectLink(text) && !parseCollectionRef(text)) return;
    setRawQuery("");
    setQuery("");
    void openPastedLink(text);
  }, [openPastedLink, rawQuery]);

  const saveToSet = useCallback((entries: ContentEntry[]) => {
    setSetsDialog({
      kind: "save",
      mods: entries.flatMap((entry) => (entry.installed ? [entry.installed] : [])),
      defaultName: "",
    });
  }, []);

  const [groupDialog, setGroupDialog] = useState<
    | { kind: "create"; keys: string[] }
    | { kind: "rename"; id: string; name: string }
    | null
  >(null);
  const canGroup = scope === "library" && !isModpacks && canEdit && !!instancePath;
  const { updateGroups } = modGroups;

  const saveGroups = useCallback(
    async (
      change: Parameters<typeof updateGroups>[0],
      message?: string,
      subject?: string,
    ) => {
      if (!(await updateGroups(change))) {
        showFailureToast(t("modGroups.saveFailed"), undefined, {
          channels: ["fs:ensure", "fs:writeJSON"],
        });
        return false;
      }
      if (message) toast.success(message, { subject });
      return true;
    },
    [t, updateGroups],
  );

  const deleteModGroup = useCallback(
    async (id: string, name: string) => {
      const snapshot = modGroups.groups;
      const index = snapshot.groups.findIndex((group) => group.id === id);
      if (index === -1) return;
      const group = snapshot.groups[index];
      const members = Object.entries(snapshot.members).filter(
        ([, groupId]) => groupId === id,
      );

      if (!(await saveGroups((file) => removeGroup(file, id)))) return;

      showUndoToast(t("modGroups.deleted"), () =>
        void saveGroups((file) => {
          if (file.groups.some((item) => item.id === id)) return file;
          const groups = [...file.groups];
          groups.splice(Math.min(index, groups.length), 0, group);
          const restored = { ...file.members };
          for (const [key, groupId] of members) {
            if (!(key in restored)) restored[key] = groupId;
          }
          return { ...file, groups, members: restored };
        }),
        { subject: name, description: t("modGroups.deletedHint") },
      );
    },
    [modGroups.groups, saveGroups, t],
  );

  const moveToGroup = useCallback(
    (entries: ContentEntry[], groupId: string) => {
      countFeature("modGroups.move");
      const name =
        groupId === UNGROUPED_ID
          ? t("modGroups.ungrouped")
          : (modGroups.groups.groups.find((group) => group.id === groupId)
              ?.name ?? "");
      void saveGroups(
        (file) =>
          assignToGroup(
            file,
            entries.map((entry) => entry.key),
            groupId,
          ),
        t("modGroups.moved", { count: entries.length }),
        name,
      );
      setSelection(new Set());
    },
    [modGroups.groups.groups, saveGroups, t],
  );

  const dragState = useMemo(() => {
    if (!dragKeys) return null;
    const sources = new Set(
      dragKeys.map((key) => groupOf(modGroups.groups, key)),
    );
    return {
      keys: new Set(dragKeys),
      hasGrouped: [...sources].some((id) => id !== UNGROUPED_ID),
      groups: modGroups.groups.groups.filter(
        (group) => !(sources.size === 1 && sources.has(group.id)),
      ),
    };
  }, [dragKeys, modGroups.groups]);

  const dropDragged = useCallback(
    (groupId: string) => {
      const keys = new Set(dragKeys ?? []);
      setDragKeys(null);
      const moving = libraryEntries.filter(
        (entry) =>
          keys.has(entry.key) && groupOf(modGroups.groups, entry.key) !== groupId,
      );
      if (moving.length > 0) moveToGroup(moving, groupId);
    },
    [dragKeys, libraryEntries, modGroups.groups, moveToGroup],
  );

  const dropToNewGroup = useCallback(() => {
    const keys = dragKeys ?? [];
    setDragKeys(null);
    if (keys.length > 0) setGroupDialog({ kind: "create", keys });
  }, [dragKeys]);

  const groupActions = useMemo<GroupHeaderActions>(
    () => ({
      onToggleCollapsed: (groupId) => {
        if (groupId !== UNGROUPED_ID) {
          void saveGroups((file) => toggleGroupCollapsed(file, groupId));
        }
      },
      onSetEnabled: (entries, enabled) => void setEnabledFor(entries, enabled),
      onRename: (id, name) => setGroupDialog({ kind: "rename", id, name }),
      onDelete: (id, name) => void deleteModGroup(id, name),
      onDrop: dropDragged,
    }),
    [deleteModGroup, dropDragged, saveGroups, setEnabledFor],
  );

  const createGroupFor = useCallback((entries: ContentEntry[]) => {
    setGroupDialog({ kind: "create", keys: entries.map((entry) => entry.key) });
  }, []);

  const showEntryFile = useCallback(
    async (entry: ContentEntry) => {
      if (!instancePath || !entry.fileName) return;
      const folder = await folderNameForType(entry.projectType);
      const path = await api.path.join(
        instancePath,
        folder,
        fileStates.disabled.has(entry.key)
          ? `${entry.fileName}.disabled`
          : entry.fileName,
      );
      await api.shell.showItemInFolder(path);
    },
    [fileStates.disabled, instancePath],
  );

  const actionContext = useMemo<ContentActionContext>(
    () => ({
      t,
      canEdit: canEdit && !isModpacks,
      isBusy,
      lockedHint,
      isEnabled: (entry) =>
        fileStates.ready
          ? !fileStates.disabled.has(entry.key)
          : !entry.markedDisabled,
      canToggle: (entry) =>
        canEdit &&
        !isModpacks &&
        canToggleType(entry.projectType) &&
        Boolean(instancePath) &&
        fileStates.present.has(entry.key),
      hasUpdate: (entry) => updateCheck.updatable.has(entry.key),
      hasFile: (entry) =>
        Boolean(instancePath) && fileStates.present.has(entry.key),
      isFileMissing: (entry) =>
        Boolean(instancePath) &&
        fileStates.missing.has(entry.key) &&
        !isBeingInstalled(entry.key),
      groups: canGroup ? modGroups.groups.groups : null,
      canFindCulprit,
      onUpdate: (entries) => applyUpdateFor(entries.map((entry) => entry.key)),
      onSetEnabled: (entries, enabled) => void setEnabledFor(entries, enabled),
      onSetPinned: setPinnedFor,
      onMoveToGroup: moveToGroup,
      onCreateGroup: createGroupFor,
      onSaveToSet: saveToSet,
      onFindCulprit: openBisect,
      onDelete: (entries) => {
        void removeEntries(entries);
        setSelection((prev) => {
          if (!entries.some((entry) => prev.has(entry.key))) return prev;
          const next = new Set(prev);
          for (const entry of entries) next.delete(entry.key);
          return next;
        });
      },
      onRestore: restoreEntry,
      onInstall: (entry) => void installProject(entry),
      onFetch: fetchMissing,
      onOpenPage: (entry) => {
        if (entry.url) void api.shell.openExternal(entry.url);
      },
      onShowFile: (entry) => void showEntryFile(entry),
      onInstallElsewhere: (entry) => {
        if (entry.project)
          openCatalogInstall({ kind: "project", project: entry.project });
      },
    }),
    [
      applyUpdateFor,
      canEdit,
      canFindCulprit,
      canGroup,
      createGroupFor,
      fetchMissing,
      fileStates,
      installProject,
      isBeingInstalled,
      instancePath,
      isBusy,
      isModpacks,
      lockedHint,
      modGroups.groups.groups,
      moveToGroup,
      openBisect,
      removeEntries,
      restoreEntry,
      saveToSet,
      setEnabledFor,
      setPinnedFor,
      showEntryFile,
      t,
      updateCheck.updatable,
    ],
  );

  const menuStateRef = useLatestRef({
    context: actionContext,
    rows,
    selection,
    isLibrary: scope === "library",
  });

  const menuFor = useCallback(
    (entry: ContentEntry) => {
      const { context, rows, selection, isLibrary } = menuStateRef.current;
      const targets =
        selection.has(entry.key) && selection.size > 1
          ? rows.filter((row) => selection.has(row.key))
          : [entry];
      return rowContentActions(context, entry, targets, isLibrary);
    },
    [menuStateRef],
  );

  const onMenuAction = useCallback(() => {
    countFeature("mods.rowMenu");
  }, []);

  const detailActions = useCallback(
    (
      entry: ContentEntry,
      extra: {
        isFavorite: boolean;
        onToggleFavorite?: () => void;
        onInstallElsewhere?: () => void;
      },
    ) => detailContentActions(actionContext, entry, extra),
    [actionContext],
  );

  const selectionActions = useMemo(
    () => installedContentActions(actionContext, selectedEntries),
    [actionContext, selectedEntries],
  );

  const rowActions = useMemo<ContentRowActions>(
    () => ({
      onOpen: openRow,
      onSelect: selectRow,
      onInstall: (entry: ContentEntry) => void installProject(entry),
      onFetch: (entry: ContentEntry) => fetchMissing([entry]),
      onDelete: (entry: ContentEntry) => void removeEntries([entry]),
      onUpdate: (entry: ContentEntry) => applyUpdateFor([installedKey(entry)]),
      onRestore: restoreEntry,
      onToggleEnabled: (entry: ContentEntry, enabled: boolean) =>
        void setEnabledFor([entry], enabled),
      onAuthor: (entry: ContentEntry) => {
        const author = entry.project?.author;
        if (author) filterByAuthor(entry.provider, author);
      },
      menuFor,
      onMenuAction,
      onDragStart: startRowDrag,
      onDragEnd: endRowDrag,
    }),
    [
      applyUpdateFor,
      endRowDrag,
      fetchMissing,
      filterByAuthor,
      installProject,
      menuFor,
      onMenuAction,
      openRow,
      removeEntries,
      restoreEntry,
      selectRow,
      setEnabledFor,
      startRowDrag,
    ],
  );

  const submitGroupDialog = (name: string) => {
    if (!groupDialog) return;

    if (groupDialog.kind === "rename") {
      void saveGroups((file) => renameGroup(file, groupDialog.id, name));
      return;
    }

    countFeature("modGroups.create");
    const id = crypto.randomUUID();
    const { keys } = groupDialog;
    void saveGroups(
      (file) => assignToGroup(addGroup(file, name, id), keys, id),
      t("modGroups.moved", { count: keys.length }),
      name,
    );
    setSelection(new Set());
  };

  const detailRef = useLatestRef(detail);

  const shaderState = useMemo(
    () =>
      projectType === ProjectType.SHADER && !isModpacks
        ? shaderSupport({
            loader,
            mods,
            jarMods:
              selectedVersion && selectedVersion.versionPath === versionPath
                ? selectedVersion.version.jarMods
                : undefined,
            disabled: fileStates.ready ? fileStates.disabled : undefined,
          })
        : null,
    [projectType, isModpacks, loader, mods, selectedVersion, versionPath, fileStates],
  );

  const openShaderLoader = useCallback(
    async (slug: string) => {
      if (!isOnline) return;
      const project = await api.modManager
        .resolveLink(Provider.MODRINTH, slug, ProjectType.MOD)
        .catch(ignoreFailure);
      if (!project) {
        showFailureToast(t("modManager.shaderLoader.notFoundSource"), undefined, {
          channels: ["modManager:resolveLink"],
          fallbackDescription: t("modManager.shaderLoader.notFoundSourceHint"),
        });
        return;
      }
      setDetailStack([]);
      void loadDetail(fromCatalogProject(project, findInstalled(project) ?? null), false);
    },
    [findInstalled, isOnline, loadDetail, t],
  );

  const openProjectLink = useCallback(
    async (href: string) => {
      const link = parseProjectLink(href);
      if (!link || !isOnline) return false;

      const project = await api.modManager.resolveLink(
        link.provider,
        link.ref,
        link.projectType,
      );
      const current = detailRef.current?.entry;
      if (!project || !current) return false;
      if (entryKey(project.provider, project.id) === current.key) return false;
      if (!typesForScope(link.provider).includes(project.projectType)) {
        return false;
      }

      setDetailStack((prev) => [...prev, current]);
      void loadDetail(
        fromCatalogProject(project, findInstalled(project) ?? null),
        true,
      );
      return true;
    },
    [detailRef, findInstalled, isOnline, loadDetail, typesForScope],
  );

  const addFromSet = useCallback(
    (projects: ILocalProject[]) => {
      if (projects.length === 0) return;
      for (const project of projects) forgetRemoved(project);
      countFeature("modSets.apply");
      void commitMods([...mods, ...projects], {
        title: t("modSets.added", { count: projects.length }),
        failTitle: t("modManager.failed.install"),
      });
    },
    [commitMods, forgetRemoved, mods, t],
  );

  const commitImport = useCallback(
    (added: ILocalProject[], mode: ImportMode) => {
      if (added.length === 0) return;
      for (const project of added) forgetRemoved(project);
      countFeature(mode === "restore" ? "mods.trashRestore" : "mods.addFiles");

      const elsewhere = [
        ...new Set(
          added
            .filter((project) => project.projectType !== projectType)
            .map((project) => t(`modManager.projectTypes.${project.projectType}`)),
        ),
      ];

      void commitMods([...latestModsRef.current, ...added], {
        ...doneTitle(mode === "restore" ? "restored" : "added", added),
        description:
          elsewhere.length > 0
            ? t("modManager.addedElsewhere", { types: elsewhere.join(", ") })
            : undefined,
        failTitle: t("modManager.failed.install"),
      });
    },
    [commitMods, doneTitle, forgetRemoved, latestModsRef, projectType, t],
  );

  const handleKeyDown = useCallback(
    (event: React.KeyboardEvent<HTMLDivElement>) => {
      if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        event.preventDefault();
        const delta = event.key === "ArrowDown" ? 1 : -1;
        const next = Math.min(
          Math.max(activeIndex + delta, 0),
          Math.max(rows.length - 1, 0),
        );
        setActiveIndex(next);
        rowVirtualizer.scrollToIndex(displayIndexOfRow[next] ?? next, {
          align: "auto",
        });
        return;
      }

      if (isInnerControl(event)) return;

      if (event.key === "Enter" && rows[activeIndex]) {
        event.preventDefault();
        openRow(rows[activeIndex]);
        return;
      }

      if (event.key === " " && rows[activeIndex]) {
        event.preventDefault();
        selectRow(rows[activeIndex], TOGGLE_GESTURE);
      }
    },
    [activeIndex, displayIndexOfRow, openRow, rows, rowVirtualizer, selectRow],
  );

  const deleteByKey = useLatestRef(() => {
    if (!canSelectRows) return false;
    const focused = rows[activeIndex];
    const targets =
      selectedEntries.length > 0
        ? selectedEntries
        : focused && isRowFocused(listElement, document.activeElement)
          ? [focused]
          : [];
    const removable = targets.filter(
      (entry) => entry.installed && !entry.pendingRemoved,
    );
    if (removable.length === 0) return false;
    void removeEntries(removable);
    setSelection(new Set());
    return true;
  });

  useEffect(() => {
    const isCoveredByLayer = () => hasOpenLayerOver(rootRef.current);

    const onGlobalKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const isTyping =
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        Boolean(target?.isContentEditable);

      if (event.key === "Delete" && !isTyping && !event.repeat) {
        if (isCoveredByLayer()) return;
        if (deleteByKey.current()) event.preventDefault();
        return;
      }

      if (event.key === "Escape" && !isTyping) {
        if (isCoveredByLayer()) return;
        if (detail) {
          event.stopPropagation();
          if (detailStack.length > 0) {
            const previous = detailStack[detailStack.length - 1];
            setDetailStack((prev) => prev.slice(0, -1));
            void loadDetail(previous, true);
          } else {
            closeDetail();
          }
          return;
        }
        if (selection.size > 0) {
          event.stopPropagation();
          setSelection(new Set());
        }
        return;
      }

      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "f") {
        event.preventDefault();
        searchRef.current?.focus();
      }
    };

    document.addEventListener("keydown", onGlobalKey, true);
    return () => document.removeEventListener("keydown", onGlobalKey, true);
  }, [closeDetail, deleteByKey, detail, detailStack, loadDetail, selection.size]);

  const activeFilterChips = useMemo(
    () =>
      buildCatalogChips(
        meta.filters,
        catalogFilters,
        catalogProvider,
        translateCategory,
      ),
    [catalogFilters, catalogProvider, meta.filters, translateCategory],
  );

  const filterChips = useMemo(
    () =>
      scope === "library"
        ? [
            ...libraryFacets.map((facet) => ({
              key: facet as string,
              label: t(`modManager.facets.${facet}`),
            })),
            ...(hideLibraries
              ? [
                  {
                    key: HIDE_LIBRARIES_CHIP_KEY,
                    label: t("modManager.hideLibraries"),
                  },
                ]
              : []),
            ...libraryCategories.map((slug) => ({
              key: `${CATEGORY_CHIP_PREFIX}${slug}`,
              label: translateCategory(
                categoryLocaleKey(slug),
                humanizeFilterName(slug),
              ),
            })),
          ]
        : activeAuthor
          ? [
              {
                key: AUTHOR_CHIP_KEY,
                label: t("modManager.authorFilter", {
                  name: activeAuthor.name,
                }),
              },
              ...activeFilterChips,
            ]
          : activeFilterChips,
    [
      activeAuthor,
      activeFilterChips,
      hideLibraries,
      libraryCategories,
      libraryFacets,
      scope,
      t,
      translateCategory,
    ],
  );

  const removeFilterChip = (key: string) => {
    if (scope === "library") {
      if (key === HIDE_LIBRARIES_CHIP_KEY) setHideLibraries(false);
      else if (key.startsWith(CATEGORY_CHIP_PREFIX)) {
        const slug = key.slice(CATEGORY_CHIP_PREFIX.length);
        setLibraryCategories((prev) => prev.filter((item) => item !== slug));
      } else setLibraryFacets((prev) => prev.filter((facet) => facet !== key));
    } else if (key === AUTHOR_CHIP_KEY) {
      setCatalogAuthor(null);
    } else {
      setCatalogFilters((prev) => toggleValue(prev, key));
    }
  };

  const clearFilterChips = () => {
    if (scope === "library") {
      setLibraryFacets([]);
      setLibraryCategories([]);
      setHideLibraries(false);
    } else {
      setCatalogFilters([]);
      setCatalogAuthor(null);
    }
  };

  const detailBase = detail?.entry ?? null;

  const detailEntry = useMemo(() => {
    if (!detailBase) return null;

    const installed = findInstalled(detailBase) ?? null;
    const removed = pendingRemoved.some(
      (item) => entryKey(item.provider, item.id) === detailBase.key,
    );

    return withInstalled(detailBase, installed, removed);
  }, [detailBase, findInstalled, pendingRemoved]);

  const detailSelectedVersion =
    detail?.versions.find((item) => item.id === detail.selectedVersionId) ??
    null;

  const deletionPlan = useMemo(() => {
    if (!detailEntry?.installed) return { remove: [], blockers: [] };
    return planDeletion(mods, detailEntry.installed);
  }, [detailEntry, mods]);

  const modpackProgress = useMemo<DetailProgress | null>(() => {
    if (!modpackStage) return null;
    if (modpackStage === "extract")
      return { label: t("modManager.extracting"), percent: extractPercent };
    return {
      label: t("downloadProgress.title"),
      percent: downloadPercent,
    };
  }, [downloadPercent, extractPercent, modpackStage, t]);

  const isEmptyLibrary =
    scope === "library" &&
    libraryEntries.length === 0 &&
    !query &&
    libraryFacets.length === 0 &&
    libraryCategories.length === 0 &&
    !hideLibraries;

  const hasActiveFilters =
    scope === "library"
      ? libraryFacets.length > 0 ||
        libraryCategories.length > 0 ||
        hideLibraries ||
        query.length > 0
      : catalogFilters.length > 0 || query.length > 0 || activeAuthor !== null;

  const resetFilters = () => {
    setRawQuery("");
    setQuery("");
    setLibraryFacets([]);
    setLibraryCategories([]);
    setHideLibraries(false);
    setCatalogFilters([]);
    setCatalogAuthor(null);
  };

  const updatableCount = updateCheck.updatable.size;
  const uncheckedCount = updateCheck.unchecked.size;
  const canShowUpdateBar = scope === "library" && canEdit && !isModpacks;
  const showConnectorHint =
    scope !== "library" &&
    needsConnector(loader, browseLoaders ? "fabric" : browseLoader) &&
    !hasConnector(mods);

  const bar =
    canSelectRows && selection.size > 0
      ? "selection"
      : isBisecting && scope === "library"
        ? "bisect"
      : canShowUpdateBar && modIdConflicts.conflicts.length > 0
        ? "conflicts"
      : canUseTrash && foreignFiles.length > 0
        ? "foreign"
        : canShowUpdateBar && duplicates.groups > 0
          ? "duplicates"
          : canShowUpdateBar && updatableCount > 0
            ? "updates"
            : canShowUpdateBar && uncheckedCount > 0
              ? "unchecked"
              : showConnectorHint
                ? "connector"
                : null;
  const showUpdatesBelow =
    canShowUpdateBar &&
    updatableCount > 0 &&
    (bar === "conflicts" || bar === "foreign" || bar === "duplicates");
  const listBusy =
    scope === "library" ? false : catalog.isLoading || !isCatalogReady;
  const isResultWave = useEntranceWave(listBusy, scope !== "library");
  return (
    <>
      <div
        ref={rootRef}
        data-file-drop-zone={isModpacks ? undefined : ""}
        className="relative flex h-full min-h-0 min-w-0 flex-col overflow-hidden"
        onDragEnter={(event) => {
          if (isModpacks) return;
          if (isLinkDrag(event)) {
            event.preventDefault();
            return;
          }
          if (!isFileDrag(event)) return;
          event.preventDefault();
          setIsDropActive(true);
        }}
        onDragOver={(event) => {
          if (isModpacks) return;
          if (isLinkDrag(event)) {
            event.preventDefault();
            event.dataTransfer.dropEffect = "link";
            return;
          }
          if (!isFileDrag(event)) return;
          event.preventDefault();
          event.dataTransfer.dropEffect =
            canEdit && !lockedHint ? "copy" : "none";
        }}
        onDragLeave={(event) => {
          if (event.currentTarget.contains(event.relatedTarget as Node)) return;
          setIsDropActive(false);
        }}
        onDrop={(event) => {
          if (isModpacks) return;
          if (isLinkDrag(event)) {
            const href = readDraggedLink(event);
            event.preventDefault();
            if (href) {
              void openPastedLink(href).then((handled) => {
                if (!handled) {
                  toast.warning(t("modManager.linkUnsupported"), {
                    description: t("modManager.linkUnsupportedHint"),
                  });
                }
              });
            }
            return;
          }
          if (!isFileDrag(event)) return;
          event.preventDefault();
          setIsDropActive(false);
          void dropFiles([...event.dataTransfer.files]);
        }}
      >
        {isDropActive && (
          <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center gap-2 rounded-xl bg-primary-veil text-sm font-medium text-foreground ring-2 ring-primary">
            <FilePlus2 className="size-4" />
            {canEdit
              ? (lockedHint ?? t("modManager.selectLocalsHint"))
              : t("modManager.dropReadOnly")}
          </div>
        )}

        <ContentToolbar
          browseLoader={browseLoaders ? ALL_LOADERS : browseLoader}
          canBrowse={canBrowse}
          browseScope={browseScope}
          canEdit={canEdit}
          catalogFilters={catalogFilters}
          catalogProvider={catalogProvider}
          catalogSort={catalogSort}
          facetCounts={facetCounts}
          categoryCounts={categoryCounts}
          categoriesLoading={modCategories.isLoading}
          libraryCategories={libraryCategories}
          setLibraryCategories={setLibraryCategories}
          hideLibraries={hideLibraries}
          setHideLibraries={setHideLibraries}
          filterQuery={filterQuery}
          gameVersions={gameVersions}
          identifiable={identifiable}
          identifyLocal={identifyLocal}
          onFindCulprit={canFindCulprit ? () => openBisect() : undefined}
          isBusy={isBusy}
          isIdentifying={isIdentifying}
          isModpacks={isModpacks}
          isOnline={isOnline}
          lockedHint={lockedHint}
          libraryEntries={libraryEntries}
          libraryFacets={libraryFacets}
          librarySort={librarySort}
          listBusy={listBusy}
          loader={loader}
          loaderOptions={loaderChoices}
          meta={meta}
          pickLocalFiles={pickLocalFiles}
          openSets={openSets}
          canApplySet={setsTarget !== null}
          projectType={projectType}
          projectTypes={projectTypes}
          providers={visibleProviders}
          rawQuery={rawQuery}
          scope={scope}
          searchRef={searchRef}
          setCatalogFilters={setCatalogFilters}
          setCatalogLoader={setCatalogLoader}
          setCatalogSort={setCatalogSort}
          setFilterQuery={setFilterQuery}
          setLibraryFacets={setLibraryFacets}
          setLibrarySort={setLibrarySort}
          setLoader={setLoader}
          setProjectType={setProjectType}
          setRawQuery={setRawQuery}
          setScope={changeScope}
          setVersion={setVersion}
          t={t}
          translateCategory={translateCategory}
          typeCounts={typeCounts}
          updateCheck={updateCheck}
          updateChannel={updateChannelControl}
          version={version}
        />

        <ContentStatusBar
          addForeignFiles={addForeignFiles}
          applyUpdateFor={applyUpdateFor}
          bar={bar}
          clearFilterChips={clearFilterChips}
          duplicates={duplicates}
          conflicts={modIdConflicts.conflicts.length}
          onKeepOneVersion={() => setIsConflictDialogOpen(true)}
          onOpenBisect={() => openBisect()}
          filterChips={filterChips}
          foreignFiles={foreignFiles}
          isBusy={isBusy}
          lockedHint={lockedHint}
          libraryEntries={libraryEntries}
          libraryFacets={libraryFacets}
          loader={loader}
          removeDuplicateRecords={removeDuplicateRecords}
          removeFilterChip={removeFilterChip}
          selection={selection}
          selectionActions={selectionActions}
          onMenuAction={onMenuAction}
          setCatalogLoader={setCatalogLoader}
          setLibraryFacets={setLibraryFacets}
          setQuery={setQuery}
          setRawQuery={setRawQuery}
          setSelection={setSelection}
          t={t}
          trashForeignFiles={trashForeignFiles}
          uncheckedCount={uncheckedCount}
          updatableCount={updatableCount}
          updateCheck={updateCheck}
          showUpdatesBelow={showUpdatesBelow}
        />

        <ContentListPane
          browseLoaders={browseLoaders}
          conflictKeys={modIdConflicts.keys}
          libraryPackKeys={packKeys}
          detailRelations={detailRelations}
          relationsScanning={relationsScanning}
          loadRelations={loadRelations}
          openInstalled={openInstalled}
          shaderSupport={shaderState}
          onOpenShaderLoader={(slug) => void openShaderLoader(slug)}
          canInstallShaderLoader={canEdit && isOnline}
          account={account}
          activeIndex={activeIndex}
          busyKey={busyKey}
          canBrowse={canBrowse}
          canEdit={canEdit}
          canFilterByAuthor={canFilterByAuthor}
          canSelectRows={canSelectRows}
          catalog={catalog}
          changedAt={changedAt}
          closeDetail={closeDetail}
          deletionPlan={deletionPlan}
          detail={detail}
          detailEntry={detailEntry}
          detailSelectedVersion={detailSelectedVersion}
          detailStack={detailStack}
          detailWidth={detailWidth}
          displayItems={displayItems}
          groupActions={groupActions}
          canDragRows={canGroup}
          dragState={dragState}
          dropToNewGroup={dropToNewGroup}
          duplicates={duplicates}
          fileStates={fileStates}
          filterByAuthor={filterByAuthor}
          findInstalled={findInstalled}
          handleKeyDown={handleKeyDown}
          hasActiveFilters={hasActiveFilters}
          hideTrashBar={hideTrashBar}
          importMode={importMode}
          importProgress={importProgress}
          installModpack={installModpack}
          installProject={installProject}
          instancePath={instancePath}
          isBusy={isBusy}
          isBeingInstalled={isBeingInstalled}
          lockedHint={lockedHint}
          detailLockedHint={
            detailEntry ? lockedHintFor(detailEntry.projectType) : undefined
          }
          isEmptyLibrary={isEmptyLibrary}
          isModpacks={isModpacks}
          isResultWave={isResultWave}
          isTranslating={isTranslating}
          lang={lang}
          listBusy={listBusy}
          loadDetail={loadDetail}
          loader={loader}
          modpackProgress={modpackProgress}
          needsFileTimes={needsFileTimes}
          openTrashFolder={openTrashFolder}
          projectType={projectType}
          removeEntries={removeEntries}
          resetFilters={resetFilters}
          restorableTrash={restorableTrash}
          restoreTrash={restoreTrash}
          rowActions={rowActions}
          rows={rows}
          rowVirtualizer={rowVirtualizer}
          scope={scope}
          selectDetailVersion={selectDetailVersion}
          selection={selection}
          setDetailStack={setDetailStack}
          setIsClearTrashOpen={setIsClearTrashOpen}
          listElement={listElement}
          setListElement={setListElement}
          detailActions={detailActions}
          librarySort={librarySort}
          setScope={changeScope}
          browseScope={browseScope}
          showTrashBar={showTrashBar}
          sizeUnits={sizeUnits}
          splitRef={splitRef}
          t={t}
          translateDetail={translateDetail}
          openProjectLink={openProjectLink}
          updateCheck={updateCheck}
          version={version}
          virtualItems={virtualItems}
        />
      </div>

      {groupDialog && (
        <ModGroupDialog
          initialName={groupDialog.kind === "rename" ? groupDialog.name : ""}
          isRename={groupDialog.kind === "rename"}
          onSubmit={submitGroupDialog}
          onClose={() => setGroupDialog(null)}
        />
      )}

      {setsDialog && (
        <ModSetsDialog
          mode={setsDialog}
          target={setsTarget}
          installed={mods}
          onAdd={addFromSet}
          onClose={() => setSetsDialog(null)}
        />
      )}

      {isConflictDialogOpen && (
        <ModIdConflictDialog
          conflicts={modIdConflicts.conflicts}
          sizeUnits={sizeUnits}
          onApply={(extras) => void keepOneVersion(extras)}
          onClose={() => setIsConflictDialogOpen(false)}
        />
      )}

      <ContentDialogs
        blockedMods={blockedMods}
        clearTrash={clearTrash}
        detail={detail}
        detailSelectedVersion={detailSelectedVersion}
        identifyReport={identifyReport}
        importing={importing}
        importMode={importMode}
        isClearTrashOpen={isClearTrashOpen}
        isImportOpen={isImportOpen}
        lang={lang}
        linkLocal={linkLocal}
        onClose={onClose}
        paths={paths}
        restorableTrash={restorableTrash}
        setBlockedMods={setBlockedMods}
        setBusyKey={setBusyKey}
        setExtractPercent={setExtractPercent}
        setIdentifyReport={setIdentifyReport}
        setImporting={setImporting}
        setIsBusy={setIsBusy}
        setIsClearTrashOpen={setIsClearTrashOpen}
        setIsImportOpen={setIsImportOpen}
        setModpack={setModpack}
        setModpackStage={setModpackStage}
        commitImport={commitImport}
        sizeUnits={sizeUnits}
        t={t}
      />
    </>
  );
}
