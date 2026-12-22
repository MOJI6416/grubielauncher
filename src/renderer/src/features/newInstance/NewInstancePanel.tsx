import {
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
} from "react";
import { useAtom, useAtomValue, useSetAtom } from "jotai";
import { useTranslation } from "react-i18next";
import { toast } from "@renderer/utilities/toast";
import {
  HardDriveDownload,
  Loader2,
  Radar,
  Signal,
  TriangleAlert,
  X,
} from "@/components/icons";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { Loader } from "@/types/Loader";
import type { IModpack as IBackendModpack } from "@/types/Backend";
import {
  ILocalProject,
  IProject,
  IVersion as IProjectVersion,
  ProjectType,
  Provider,
} from "@/types/ModManager";
import { VERSION_INSTALL_CANCELLED } from "@/types/InstallationProgress";
import type { ModrinthServer } from "@/types/ModrinthServers";
import { DownloaderInfo } from "@/types/Downloader";
import {
  accountAtom,
  authDataAtom,
  installActiveAtom,
  internetAtom,
  isDownloadedVersionAtom,
  isOwnerVersionAtom,
  networkAtom,
  pathsAtom,
  settingsAtom,
  versionsAtom,
} from "@renderer/stores/atoms";
import { loaders } from "@renderer/components/Loaders";
import {
  BlockedMods,
  areBlockedModsReady,
  checkBlockedMods,
  type IBlockedMod,
} from "@renderer/components/Modals/BlockedMods";
import { navigate } from "@renderer/navigation/navigate";
import { instanceKey } from "@renderer/features/instances/selectors";
import { openTaskCenter } from "@renderer/features/install/installUi";
import { withLauncherTemp } from "@renderer/features/instances/launcherTemp";
import {
  lazyWithPreload,
  schedulePreload,
} from "@renderer/utilities/lazyPreload";
import { revokePreviousBlobUrl } from "@renderer/utilities/file";
import {
  reportIpcFailure,
  showFailureToast,
} from "@renderer/utilities/failures";
import {
  parsePackShareCode,
  withPackRequestTimeout,
} from "@renderer/utilities/packShare";
import { instanceJavaMajor } from "@/shared/javaVersions";
import {
  getUnavailableConnectivityProblem,
  loaderRequiresBackend,
} from "@renderer/utilities/connectivity";
import { CommunityBrowser } from "@renderer/features/community/CommunityBrowser";
import { DiscoverSwitch } from "@renderer/features/servers/discover/DiscoverSwitch";
import { ServerDiscovery } from "@renderer/features/servers/discover/ServerDiscovery";
import {
  serverEntryOf,
  serverVersionPreference,
} from "@renderer/features/servers/discover/serverFit";
import { CustomForm } from "./CustomForm";
import { IdentityFields } from "./IdentityFields";
import { InstallView } from "./InstallView";
import { ModpackBrowser } from "./ModpackBrowser";
import { PackConfirm } from "./PackConfirm";
import { CodeSource, FileSource, ServerSource } from "./PackSources";
import {
  INSTANCE_CONTENT_FAILED,
  INSTANCE_FOLDER_EXISTS,
  createInstance,
} from "./createInstance";
import {
  downloadModpack,
  readBlockedModpack,
  type ModpackDownloadStage,
} from "./downloadModpack";
import { withExtractProgress } from "@renderer/utilities/archiveProgress";
import { checkInstanceName, suggestInstanceName } from "./nameValidation";
import { hasLocalContent, summarizePackContent } from "./packSummary";
import { resolvePackVersions } from "./resolvePackVersions";
import { buildSharedPack } from "./sharedPack";
import { creationBlockers, creationWarnings } from "./creationPlan";
import {
  presenceItems,
  skippedJarFiles,
  skippedJarKeys,
  unknownJarsOf,
  withoutSkipped,
  type UnknownJar,
} from "./unknownJars";
import { PackStageProgress } from "./PackStageProgress";
import {
  type ServerTarget,
  parseServerAddress,
  serverInstanceName,
  serverListName,
} from "./serverTarget";
import {
  EMPTY_ARGUMENTS,
  NewInstanceSource,
  createInitialState,
  isPackLocked,
  needsPackPicker,
  newInstanceReducer,
  packVersionIssue,
} from "./state";
import { useServerProbe } from "./useServerProbe";
import { useKnownServers, useOwnModpacks } from "./useSuggestions";
import { useInstanceFolderNames } from "./useInstanceFolders";
import { useVersionCatalog } from "./useVersionCatalog";
import { versionKind } from "./versionCatalog";
import { useSlidingIndicator } from "@renderer/utilities/useSlidingIndicator";
import { PageHeader } from "@renderer/components/layout/PageHeader";
import { shortenPath } from "@renderer/features/instances/instanceOverview";
import { SlidingIndicator } from "@renderer/components/SlidingIndicator";
import { useRedact } from "@renderer/features/streamer/streamerMode";
import { ContentProviderIcon } from "@renderer/components/ContentProviderIcon";
import { ignoreFailure } from "@renderer/utilities/ignoreFailure";
import { setOptionalEnabled } from "@/shared/modpackOptional";
import { showNotEnoughSpaceToast } from "@renderer/utilities/diskRoom";
import { Hint } from "@renderer/components/Hint";
import { useLauncherImportWizard } from "@renderer/features/launcherImport/useLauncherImportWizard";
import {
  LauncherImportBody,
  LauncherImportFooter,
  openImportedInstance,
} from "@renderer/features/launcherImport/LauncherImportView";
import { countFeature } from "@renderer/features/usage/usage";
import type { UsageFeature } from "@/shared/usageFeatures";
import { NEW_INSTANCE_SOURCES } from "./sources";

const api = window.api;

const LazyImageCropper = lazyWithPreload(() =>
  import("@renderer/components/ImageCropper").then((module) => ({
    default: module.ImageCropper,
  })),
);

type BusyKind = "file" | "code" | "modpack" | "install" | null;

type ServerMode = "modrinth" | "address";

const CREATE_FEATURES: Partial<Record<NewInstanceSource, UsageFeature>> = {
  custom: "newInstance.custom",
  community: "newInstance.community",
  catalog: "newInstance.catalog",
  code: "newInstance.code",
  file: "newInstance.file",
  server: "newInstance.server",
};

const SOURCES = NEW_INSTANCE_SOURCES;

export function NewInstancePanel({
  closeModal,
  modpack,
  catalogPack,
  modrinthServer,
  source,
  successCallback,
  importFilePath,
}: {
  closeModal: () => void;
  modpack?: IBackendModpack;
  catalogPack?: { project: IProject; version: IProjectVersion };
  modrinthServer?: ModrinthServer;
  source?: NewInstanceSource;
  successCallback?: () => void;
  importFilePath?: string;
}) {
  const { t } = useTranslation();
  const redact = useRedact();
  const sourceIndicator = useSlidingIndicator<HTMLDivElement>();
  const [state, dispatch] = useReducer(
    newInstanceReducer,
    source ?? (modpack ? "code" : catalogPack ? "catalog" : "custom"),
    createInitialState,
  );

  const [busy, setBusy] = useState<BusyKind>(null);
  const [shareCode, setShareCode] = useState("");
  const [modpackStage, setModpackStage] = useState<ModpackDownloadStage>(null);
  const [extractPercent, setExtractPercent] = useState<number | null>(null);

  useEffect(() => {
    if (!busy) setExtractPercent(null);
  }, [busy]);
  const [downloadInfo, setDownloadInfo] = useState<DownloaderInfo | null>(null);
  const [pendingModpack, setPendingModpack] = useState<{
    project: IProject;
    version: IProjectVersion;
  } | null>(null);
  const [blockedMods, setBlockedMods] = useState<IBlockedMod[]>([]);
  const [isBlockedOpen, setBlockedOpen] = useState(false);
  const [cropSource, setCropSource] = useState("");
  const [jarCheck, setJarCheck] = useState<{
    checking: boolean;
    unknown: UnknownJar[];
  }>({ checking: false, unknown: [] });
  const [installUnknown, setInstallUnknown] = useState<ReadonlySet<string>>(
    () => new Set(),
  );
  const [serverMode, setServerMode] = useState<ServerMode>("modrinth");
  const [pinnedServer, setPinnedServer] = useState(modrinthServer);

  const account = useAtomValue(accountAtom);
  const authData = useAtomValue(authDataAtom);
  const versions = useAtomValue(versionsAtom);
  const paths = useAtomValue(pathsAtom);
  const settings = useAtomValue(settingsAtom);
  const isInternetOnline = useAtomValue(internetAtom);
  const isBackendOnline = useAtomValue(networkAtom);
  const isInstallActive = useAtomValue(installActiveAtom);
  const [, setDownloadedVersion] = useAtom(isDownloadedVersionAtom);
  const setOwnerVersion = useSetAtom(isOwnerVersionAtom);

  const importedPathRef = useRef<string | null>(null);
  const packRequestRef = useRef(0);
  const installAbortRef = useRef<AbortController | null>(null);
  const isMountedRef = useRef(true);
  const probe = useServerProbe();
  const launcherImport = useLauncherImportWizard(state.source === "launchers");
  const ownModpacks = useOwnModpacks(
    state.source === "code" && !state.pack && isBackendOnline,
  );
  const knownServers = useKnownServers(
    state.source === "server" && !state.serverTarget,
  );

  const folderNames = useInstanceFolderNames();
  const instanceNames = useMemo(
    () => versions.map((version) => version.version.name),
    [versions],
  );
  const takenNames = useMemo(
    () => [...instanceNames, ...folderNames],
    [folderNames, instanceNames],
  );
  const nameCheck = useMemo(
    () => checkInstanceName(state.name, instanceNames, folderNames),
    [folderNames, instanceNames, state.name],
  );

  const isPicking = needsPackPicker(state);
  const isLocked = isPackLocked(state);
  const isInstalling = busy === "install";

  useEffect(() => {
    return schedulePreload([LazyImageCropper.preload], 900);
  }, []);

  useEffect(() => {
    return api.events.onDownloaderInfo(setDownloadInfo);
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      if (isInstalling) return;

      const target = event.target as HTMLElement | null;
      if (
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        target?.isContentEditable
      ) {
        return;
      }

      if (
        document.querySelector(
          "[data-slot=dialog-content],[data-slot=alert-dialog-content],[data-radix-popper-content-wrapper]",
        )
      ) {
        return;
      }

      event.preventDefault();
      closeModal();
    };

    window.addEventListener("keydown", onKeyDown);

    return () => window.removeEventListener("keydown", onKeyDown);
  }, [closeModal, isInstalling]);

  useEffect(() => {
    isMountedRef.current = true;

    return () => {
      isMountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    const pack = state.pack;
    setInstallUnknown(new Set());
    if (!pack || pack.foreign) {
      setJarCheck({ checking: false, unknown: [] });
      return;
    }

    let cancelled = false;
    setJarCheck({ checking: true, unknown: [] });
    void (async () => {
      const items = await presenceItems(state.mods, pack, api.path.join);
      const result =
        items.length > 0
          ? await api.modManager.catalogPresence(items)
          : { unknown: [], unchecked: [] };
      if (!cancelled) {
        setJarCheck({ checking: false, unknown: unknownJarsOf(result) });
      }
    })().catch(() => {
      if (!cancelled) setJarCheck({ checking: false, unknown: [] });
    });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.pack]);

  useEffect(() => {
    setDownloadedVersion(state.pack?.kind === "share");
    setOwnerVersion(state.pack ? state.pack.isOwner : true);
  }, [setDownloadedVersion, setOwnerVersion, state.pack]);

  const catalog = useVersionCatalog(
    state,
    dispatch,
    { isInternetOnline, isBackendOnline },
    !isLocked && (state.source === "custom" || state.source === "server"),
  );

  useEffect(() => {
    if (state.pack || state.source === "catalog" || !state.minecraftVersion) {
      return;
    }

    const base =
      state.source === "server" && state.serverTarget
        ? serverInstanceName(state.serverTarget)
        : `${loaders[state.loader].name} ${state.minecraftVersion.id}`;

    dispatch({
      type: "autoName",
      value: suggestInstanceName(base, takenNames),
    });
  }, [
    state.loader,
    state.minecraftVersion,
    state.pack,
    state.serverTarget,
    state.source,
    takenNames,
  ]);

  const discardTempPack = useCallback(async (target?: string) => {
    if (!target) return;

    await api.fs.rimraf(target).catch(ignoreFailure);
  }, []);

  const cleanupTemp = useCallback(async () => {
    const target =
      state.pack?.importData?.path ?? state.pack?.importModpack?.folderPath;
    if (!target) return;

    await api.fs.rimraf(target).catch(ignoreFailure);
  }, [state.pack]);

  const applyImportedPack = useCallback(
    async (imported: Awaited<ReturnType<typeof api.version.import>>) => {
      if (imported.type === "gl" && imported.gl) {
        const { conf, servers, options } = imported.gl;

        dispatch({
          type: "applyPack",
          pack: {
            kind: "file",
            title: conf.name,
            isOwner: true,
            importData: imported.gl,
          },
          content: {
            name: suggestInstanceName(conf.name, takenNames),
            image: conf.image,
            loader: conf.loader.name,
            minecraftVersion: conf.version,
            loaderVersion: conf.loader.version,
            mods: conf.loader.mods,
            servers,
            options,
            runArguments: conf.runArguments || EMPTY_ARGUMENTS,
            quickServer: conf.quickServer || "",
          },
        });
        return true;
      }

      if (imported.type === "other" && imported.other) {
        const pack = imported.other;
        const resolution = await resolvePackVersions(pack);

        dispatch({
          type: "applyPack",
          pack: {
            kind: "file",
            title: pack.name,
            isOwner: true,
            importModpack: pack,
          },
          content: {
            name: suggestInstanceName(pack.name, takenNames),
            image: pack.image || "",
            loader: pack.loader ?? "vanilla",
            minecraftVersion: resolution.minecraftVersion,
            loaderVersion: resolution.loaderVersion,
            mods: pack.mods,
            servers: [],
            options: "",
            runArguments: EMPTY_ARGUMENTS,
            quickServer: "",
          },
          versionIssue: packVersionIssue(resolution),
        });

        if (resolution.issue) {
          dispatch({
            type: "loaderVersionsLoaded",
            versions: resolution.loaderVersions,
            issue: resolution.issue,
          });
        }

        if (resolution.versionMissing) toast.error(t("versions.notFound"));
        if (resolution.catalogFailed) {
          showFailureToast(t("versions.listLoadFailed"), undefined, {
            channels: ["versions:getList"],
          });
        }

        return true;
      }

      return false;
    },
    [t, takenNames],
  );

  const importFromFile = useCallback(
    async (filePath: string) => {
      const requestId = ++packRequestRef.current;
      setBusy("file");

      try {
        const tempPath = await api.path.join(paths.launcher, "temp");
        const imported = await withExtractProgress(
          filePath,
          setExtractPercent,
          () => api.version.import(filePath, tempPath),
        );

        if (requestId !== packRequestRef.current) {
          await discardTempPack(
            imported.gl?.path ?? imported.other?.folderPath,
          );
          return;
        }

        const applied = await applyImportedPack(imported);
        if (!applied) throw new Error("import failed");
      } catch (error) {
        if (requestId !== packRequestRef.current) return;

        if (
          !reportIpcFailure(t("addVersion.fromFile.error"), ["version:import"])
        ) {
          showFailureToast(t("addVersion.fromFile.error"), error, {
            fallbackDescription: t("addVersion.fromFile.errorUnsupported"),
          });
        }
      } finally {
        if (requestId === packRequestRef.current) setBusy(null);
      }
    },
    [applyImportedPack, discardTempPack, paths.launcher, t],
  );

  useEffect(() => {
    if (!importFilePath || importedPathRef.current === importFilePath) return;

    importedPathRef.current = importFilePath;
    dispatch({ type: "selectSource", source: "file" });
    void importFromFile(importFilePath);
  }, [importFilePath, importFromFile]);

  const applySharedModpack = useCallback(
    (shared: IBackendModpack, ownedByUser?: boolean) => {
      const { pack, content } = buildSharedPack(shared, {
        authSub: authData?.sub,
        ownedByUser,
        takenNames,
      });

      dispatch({ type: "applyPack", pack, content });
    },
    [authData?.sub, takenNames],
  );

  useEffect(() => {
    if (!modpack) return;
    applySharedModpack(modpack);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [modpack]);

  const searchByCode = useCallback(async () => {
    const requestId = ++packRequestRef.current;
    setBusy("code");
    const code = parsePackShareCode(shareCode);
    if (code !== shareCode.trim()) setShareCode(code);

    try {
      const response = await withPackRequestTimeout(
        api.backend.getModpack(account?.accessToken || "", code),
      );

      if (requestId !== packRequestRef.current) return;

      if (response.data) {
        applySharedModpack(response.data);
      } else if (response.status === "not_found") {
        toast.error(t("addVersion.fromServer.notFound"));
      } else {
        showFailureToast(t("addVersion.fromServer.loadError"), undefined, {
          channels: ["backend:getModpack"],
          fallbackDescription: t("addVersion.fromServer.loadErrorHint"),
        });
      }
    } catch (error) {
      if (requestId !== packRequestRef.current) return;

      showFailureToast(t("addVersion.fromServer.loadError"), error, {
        fallbackDescription: t("addVersion.fromServer.timeoutHint"),
      });
    } finally {
      if (requestId === packRequestRef.current) setBusy(null);
    }
  }, [account?.accessToken, applySharedModpack, shareCode, t]);

  const applyModpackResult = useCallback(
    async (
      result: Awaited<ReturnType<typeof downloadModpack>>,
      project: IProject,
      version: IProjectVersion,
    ) => {
      if (result.status === "blocked") {
        setPendingModpack({ project, version });
        setBlockedMods([result.blocked]);
        setBlockedOpen(true);
        return;
      }

      if (result.status === "failed") {
        if (showNotEnoughSpaceToast(t("versions.installError"), result.error)) {
          return;
        }
        if (result.downloadSource) {
          showFailureToast(t("modManager.modpackDownloadFailed"), result.error, {
            channels: ["file:download"],
            fallbackDescription: t("modManager.modpackDownloadFailedHint", {
              source: result.downloadSource,
            }),
          });
          return;
        }
        showFailureToast(t("modManager.notModpack"), result.error, {
          channels: ["modManager:checkModpack", "file:download"],
          fallbackDescription: t("modManager.notModpackHint"),
        });
        return;
      }

      const pack = result.modpack;
      const resolution = await resolvePackVersions(pack);

      dispatch({
        type: "applyPack",
        pack: {
          kind: "modpack",
          title: pack.name || project.title,
          provider: project.provider,
          isOwner: true,
          importModpack: pack,
        },
        content: {
          name: suggestInstanceName(pack.name || project.title, takenNames),
          image: pack.image || project.iconUrl || "",
          loader: pack.loader ?? "vanilla",
          minecraftVersion: resolution.minecraftVersion,
          loaderVersion: resolution.loaderVersion,
          mods: pack.mods,
          servers: [],
          options: "",
          runArguments: EMPTY_ARGUMENTS,
          quickServer: "",
        },
        versionIssue: packVersionIssue(resolution),
      });

      if (resolution.issue) {
        dispatch({
          type: "loaderVersionsLoaded",
          versions: resolution.loaderVersions,
          issue: resolution.issue,
        });
      }
    },
    [t, takenNames],
  );

  const retryPackVersions = useCallback(async () => {
    const pack = state.pack?.importModpack;
    if (!pack) return;

    const requestId = ++packRequestRef.current;
    setBusy("modpack");

    try {
      const resolution = await resolvePackVersions(pack);

      if (requestId !== packRequestRef.current) return;

      dispatch({
        type: "packVersionsResolved",
        minecraftVersion: resolution.minecraftVersion,
        loaderVersion: resolution.loaderVersion,
        loaderVersions: resolution.loaderVersions,
        issue: resolution.issue,
        versionIssue: packVersionIssue(resolution),
      });
    } finally {
      if (requestId === packRequestRef.current) setBusy(null);
    }
  }, [state.pack?.importModpack]);

  const pickModpack = useCallback(
    async (project: IProject, version: IProjectVersion) => {
      const requestId = ++packRequestRef.current;
      setBusy("modpack");

      try {
        const result = await downloadModpack(
          project,
          version,
          setModpackStage,
          setExtractPercent,
        );

        if (requestId !== packRequestRef.current) {
          if (result.status === "ok") {
            await discardTempPack(result.modpack.folderPath);
          }
          return;
        }

        await applyModpackResult(result, project, version);
      } finally {
        if (requestId === packRequestRef.current) {
          setBusy(null);
          setModpackStage(null);
        }
      }
    },
    [applyModpackResult, discardTempPack],
  );

  const catalogPackRef = useRef(catalogPack);

  useEffect(() => {
    const requested = catalogPackRef.current;
    if (!requested) return;

    catalogPackRef.current = undefined;
    void pickModpack(requested.project, requested.version);
  }, [pickModpack]);

  const pickModrinthServer = useCallback(
    async (server: ModrinthServer) => {
      const parsed = parseServerAddress(server.address);
      const target: ServerTarget = {
        host: parsed?.host ?? server.address,
        port: parsed?.port ?? null,
        address: parsed?.address ?? server.address,
        label: server.name,
      };
      const entry = serverEntryOf(server);

      if (server.content.kind === "vanilla") {
        const gameVersions = serverVersionPreference(server.content);

        dispatch({
          type: "applyServer",
          target,
          server: entry,
          logo: server.iconUrl ?? undefined,
          gameVersions,
        });

        if (
          state.versions.length > 0 &&
          gameVersions.length > 0 &&
          !state.versions.some((item) => gameVersions.includes(item.id))
        ) {
          toast.warning(t("newInstance.server.versionMissing"), {
            description: t("newInstance.server.versionMissingHint"),
          });
        }
        return;
      }

      const requestId = ++packRequestRef.current;
      setBusy("modpack");

      try {
        const pack = await api.servers
          .discoverPack(server.content.projectId, server.content.versionId)
          .catch(ignoreFailure);

        if (requestId !== packRequestRef.current) return;

        if (!pack) {
          showFailureToast(t("servers.discover.packFailed"), undefined, {
            channels: ["servers:discoverPack"],
            fallbackDescription: t("servers.discover.packFailedHint"),
          });
          return;
        }

        const result = await downloadModpack(
          pack.project,
          pack.version,
          setModpackStage,
          setExtractPercent,
        );

        if (requestId !== packRequestRef.current) {
          if (result.status === "ok") {
            await discardTempPack(result.modpack.folderPath);
          }
          return;
        }

        await applyModpackResult(result, pack.project, pack.version);

        if (result.status !== "ok" || requestId !== packRequestRef.current) {
          return;
        }

        dispatch({
          type: "applyServer",
          target,
          server: entry,
          logo:
            server.iconUrl ??
            (result.modpack.image || pack.project.iconUrl || undefined),
        });
        dispatch({
          type: "autoName",
          value: suggestInstanceName(server.name, takenNames),
        });
      } finally {
        if (requestId === packRequestRef.current) {
          setBusy(null);
          setModpackStage(null);
        }
      }
    },
    [applyModpackResult, discardTempPack, state.versions, t, takenNames],
  );

  const modrinthServerRef = useRef(modrinthServer);

  useEffect(() => {
    const requested = modrinthServerRef.current;
    if (!requested) return;

    modrinthServerRef.current = undefined;
    void pickModrinthServer(requested);
  }, [pickModrinthServer]);

  const useServer = useCallback(() => {
    const target = probe.probe;
    if (target.status !== "online" || !target.minecraftVersion) return;

    const entry = state.versions.find(
      (item) => item.id === target.minecraftVersion,
    );

    dispatch({
      type: "applyServer",
      target: {
        host: target.host,
        port: null,
        address: target.address,
      },
      server: {
        name: serverListName(target.motd, target.host),
        ip: target.address,
        acceptTextures: null,
      },
      logo: target.favicon,
    });

    if (entry) dispatch({ type: "selectVersion", version: entry });
    else {
      toast.warning(t("newInstance.server.versionMissing"), {
        description: t("newInstance.server.versionMissingHint"),
      });
    }
  }, [probe.probe, state.versions, t]);

  const contentSummary = useMemo(
    () => summarizePackContent(state.mods),
    [state.mods],
  );

  const substituteFromModrinth = useCallback(
    async (blocked: IBlockedMod, project: IProject) => {
      try {
        const found = await api.modManager.getVersions(
          Provider.MODRINTH,
          project.id,
          {
            version: state.minecraftVersion?.id,
            loader: state.loader,
            projectType: ProjectType.MOD,
            modUrl: project.url,
          },
        );

        const version = found?.[0];
        if (!version?.files?.length) return false;

        const replacement: ILocalProject = {
          title: project.title,
          description: project.description,
          projectType: ProjectType.MOD,
          iconUrl: project.iconUrl,
          url: project.url,
          provider: Provider.MODRINTH,
          id: project.id,
          version: {
            id: version.id,
            dependencies: [],
            files: version.files,
          },
        };

        const next = [...state.mods];
        const index = next.findIndex((mod) => mod.id === blocked.projectId);
        if (index === -1) next.push(replacement);
        else next[index] = replacement;

        dispatch({ type: "setMods", mods: next });

        return true;
      } catch {
        return false;
      }
    },
    [state.loader, state.minecraftVersion?.id, state.mods],
  );

  const blockers = useMemo(
    () =>
      creationBlockers({
        hasAccount: !!account,
        isInternetOnline,
        isBackendOnline,
        loader: state.loader,
        nameOk: nameCheck.ok,
        hasMinecraftVersion: !!state.minecraftVersion,
        hasLoaderVersion: !!state.loaderVersion,
        loaderVersionUnresolved: state.loaderVersionIssue !== null,
        checkingJars: jarCheck.checking,
      }),
    [
      account,
      isBackendOnline,
      isInternetOnline,
      jarCheck.checking,
      nameCheck.ok,
      state.loader,
      state.loaderVersion,
      state.loaderVersionIssue,
      state.minecraftVersion,
    ],
  );

  const warnings = useMemo(() => {
    const list = creationWarnings({
      versionKind: state.minecraftVersion
        ? versionKind(state.minecraftVersion.type)
        : null,
      javaMajor: state.minecraftVersion
        ? instanceJavaMajor(
            state.minecraftVersion.id,
            state.loader,
            undefined,
            state.loaderVersion?.id,
          )
        : null,
      hasLocalMods: hasLocalContent(state.mods),
      unknownJars: jarCheck.unknown.length,
      bytes: contentSummary.bytes,
      isBackendOnline,
      needsBackend: !!state.pack?.shareCode,
    });

    return list.map((warning) => t(`newInstance.warnings.${warning}`));
  }, [
    contentSummary.bytes,
    isBackendOnline,
    jarCheck.unknown.length,
    state.loader,
    state.loaderVersion?.id,
    state.minecraftVersion,
    state.mods,
    state.pack?.shareCode,
    t,
  ]);

  const separator = paths.minecraft.includes("\\") ? "\\" : "/";
  const folderPath = `${paths.minecraft}${separator}versions${separator}${state.name.trim()}`;

  const owned = useMemo(() => {
    const map = new Map<string, string[]>();
    for (const item of versions) {
      const id = item.version.version.id;
      map.set(id, [...(map.get(id) ?? []), item.version.name]);
    }
    return map;
  }, [versions]);

  const unavailableLoaders = useMemo(() => {
    if (isBackendOnline) return {};

    return {
      forge: t("newInstance.loaderNeedsBackend"),
      neoforge: t("newInstance.loaderNeedsBackend"),
    } as Partial<Record<Loader, string>>;
  }, [isBackendOnline, t]);

  const beginInstall = useCallback(() => {
    const controller = new AbortController();
    installAbortRef.current = controller;
    setBusy("install");

    return controller;
  }, []);

  const runCreate = useCallback(
    async (resolvedBlocked: IBlockedMod[], mods = state.mods) => {
      if (!state.minecraftVersion) return;

      const controller =
        installAbortRef.current && !installAbortRef.current.signal.aborted
          ? installAbortRef.current
          : beginInstall();

      setBusy("install");

      try {
        const { minecraftVersion } = state;
        const { instance, extraFilesFailed } = await withLauncherTemp(
          async () => {
            const skipped = skippedJarKeys(jarCheck.unknown, installUnknown);
            if (skipped.size > 0 && state.pack) {
              for (const file of await skippedJarFiles(
                mods,
                skipped,
                state.pack,
                api.path.join,
              )) {
                await api.fs.rimraf(file).catch(ignoreFailure);
              }
            }

            return createInstance({
              name: state.name,
              image: state.image,
              loader: state.loader,
              loaderVersion: state.loaderVersion,
              minecraftVersion,
              mods: withoutSkipped(mods, skipped),
              servers: state.servers,
              options: state.options,
              runArguments: state.runArguments,
              quickServer: state.quickServer,
              pack: state.pack,
              blockedMods: resolvedBlocked,
              optifine: state.optifine,
              signal: controller.signal,
            });
          },
        );

        setBlockedMods([]);
        const createFeature = CREATE_FEATURES[state.source];
        if (createFeature) countFeature(createFeature);

        if (extraFilesFailed) {
          toast.warning(t("newInstance.extraFilesFailed"), {
            subject: instance.version.name,
            description: t("newInstance.extraFilesFailedHint"),
          });
        } else {
          toast.success(t("versions.added"), {
            subject: instance.version.name,
          });
        }

        successCallback?.();

        if (isMountedRef.current) {
          closeModal();
          navigate(
            { name: "instance", id: instanceKey(instance) },
            { force: true, replace: true },
          );
        }
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        if (message === VERSION_INSTALL_CANCELLED) {
          toast.info(t("newInstance.installCancelled"));
        } else if (message === INSTANCE_FOLDER_EXISTS) {
          toast.error(t("newInstance.name.folderTakenTitle"), {
            subject: state.name.trim(),
          });
        } else if (message === INSTANCE_CONTENT_FAILED) {
          showFailureToast(t("newInstance.contentFailedTitle"), undefined, {
            channels: ["fs:copy", "fs:ensure", "fs:writeFile", "servers:write"],
            fallbackDescription: t("newInstance.contentFailedHint"),
          });
        } else if (!showNotEnoughSpaceToast(t("versions.installError"), error)) {
          showFailureToast(t("versions.installError"), error);
        }
      } finally {
        if (installAbortRef.current === controller) {
          installAbortRef.current = null;
        }
        setBusy(null);
      }
    },
    [
      beginInstall,
      closeModal,
      installUnknown,
      jarCheck.unknown,
      state,
      successCallback,
      t,
    ],
  );

  const handleCreate = useCallback(async () => {
    if (isInstallActive) toast.info(t("taskCenter.queued"));

    if (state.mods.length === 0 || state.pack?.importData) {
      void runCreate([]);
      return;
    }

    const controller = beginInstall();

    try {
      const versionPath = await api.path.join(
        paths.minecraft,
        "versions",
        state.name.trim(),
      );
      const result = await withLauncherTemp(() =>
        checkBlockedMods(state.mods, versionPath),
      );

      if (controller.signal.aborted) {
        installAbortRef.current = null;
        setBusy(null);
        toast.info(t("newInstance.installCancelled"));
        return;
      }

      if (result.mods !== state.mods) {
        dispatch({ type: "setMods", mods: result.mods });
      }

      if (result.blockedMods.length > 0) {
        installAbortRef.current = null;
        setBusy(null);
        setBlockedMods(result.blockedMods);
        setBlockedOpen(true);
        return;
      }

      void runCreate([], result.mods);
    } catch (error) {
      installAbortRef.current = null;
      setBusy(null);
      showFailureToast(t("versions.installError"), error);
    }
  }, [beginInstall, isInstallActive, paths.minecraft, runCreate, state, t]);

  const offlineReason = !isInternetOnline
    ? t("newInstance.blockers.internet")
    : null;

  const communityOfflineProblem = getUnavailableConnectivityProblem(true, {
    isInternetOnline,
    isBackendOnline,
  });

  const changeSource = (source: NewInstanceSource) => {
    if (source === state.source) return;
    packRequestRef.current += 1;
    setBusy(null);
    setModpackStage(null);
    void cleanupTemp();
    probe.reset();
    setPinnedServer(undefined);
    setShareCode("");
    dispatch({ type: "selectSource", source });
  };

  const dropPack = () => {
    packRequestRef.current += 1;
    void cleanupTemp();
    dispatch({ type: "clearPack" });
  };

  const openInstalled = (key: string) => {
    closeModal();
    navigate({ name: "instance", id: key }, { force: true, replace: true });
  };

  const sourceEnabled = SOURCES.map(
    (source) => !isInstalling && (!modpack || source === state.source),
  );

  const javaMajor = state.minecraftVersion
    ? instanceJavaMajor(
        state.minecraftVersion.id,
        state.loader,
        undefined,
        state.loaderVersion?.id,
      )
    : null;

  const summary = state.minecraftVersion
    ? [
        `Minecraft ${state.minecraftVersion.id}`,
        state.loader === "vanilla"
          ? t("newInstance.vanilla")
          : [loaders[state.loader].name, state.loaderVersion?.id]
              .filter(Boolean)
              .join(" "),
        javaMajor ? `Java ${javaMajor}` : "",
        state.minecraftVersion.serverManager || state.pack
          ? ""
          : t("newInstance.noOwnServer"),
      ]
        .filter(Boolean)
        .join(" · ")
    : "";

  const blockerLabel = blockers.length
    ? t(`newInstance.blockers.${blockers[0]}`)
    : "";

  const folderNote = {
    text: shortenPath(redact.path(folderPath), 2),
    title: redact.path(folderPath),
    mono: true,
  };

  const serverSwitch = (
    <DiscoverSwitch
      value={serverMode}
      compact
      disabled={busy !== null}
      onChange={setServerMode}
      items={[
        {
          id: "modrinth",
          label: "Modrinth",
          icon: (
            <ContentProviderIcon
              provider={Provider.MODRINTH}
              className="size-4"
            />
          ),
        },
        {
          id: "address",
          label: t("servers.discover.byAddress"),
          icon: <Radar className="size-4" />,
        },
      ]}
    />
  );

  const serverChip = state.serverTarget && (
    <div className="flex h-9 min-w-0 shrink items-center gap-2 rounded-lg bg-surface-2 pr-1 pl-3">
      <Signal className="size-4 shrink-0 text-success" />
      <Hint
        content={t("newInstance.server.applied", {
          address: redact.value(state.serverTarget.address),
        })}
        variant="text"
        truncatedOnly
      >
        <span className="min-w-0 truncate text-body text-muted-foreground">
          {t("newInstance.server.applied", {
            address: redact.value(state.serverTarget.address),
          })}
        </span>
      </Hint>
      <Hint content={t("newInstance.server.clear")}>
        <Button
          variant="ghost"
          size="icon-xs"
          aria-label={t("newInstance.server.clear")}
          onClick={() => {
            setPinnedServer(undefined);
            if (state.pack) dropPack();
            else dispatch({ type: "clearServer" });
          }}
        >
          <X />
        </Button>
      </Hint>
    </div>
  );

  return (
    <>
      <section className="flex h-full min-h-0 flex-col gap-4">
        <div className="flex shrink-0 flex-col gap-1">
          <PageHeader title={t("versions.create")} />
          <div
            ref={sourceIndicator.containerRef}
            role="tablist"
            aria-label={t("addVersion.sourceTitle")}
            className="relative flex h-10 shrink-0 items-center gap-6 border-b border-border"
            onKeyDown={(event) => {
              const step =
                event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
              if (!step) return;
              event.preventDefault();
              const from = SOURCES.indexOf(state.source);
              for (let offset = 1; offset <= SOURCES.length; offset += 1) {
                const index =
                  (from + step * offset + SOURCES.length) % SOURCES.length;
                if (!sourceEnabled[index]) continue;
                changeSource(SOURCES[index]);
                event.currentTarget
                  .querySelectorAll<HTMLElement>('[role="tab"]')
                  .item(index)
                  ?.focus();
                return;
              }
            }}
          >
            {SOURCES.map((source, index) => {
              const selected = state.source === source;

              return (
                <button
                  key={source}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  data-indicator-active={selected}
                  tabIndex={selected ? 0 : -1}
                  disabled={!sourceEnabled[index]}
                  onClick={() => changeSource(source)}
                  className={cn(
                    "relative flex h-10 shrink-0 items-center text-sm font-medium whitespace-nowrap transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-40",
                    selected
                      ? "text-foreground"
                      : "text-muted-foreground enabled:hover:text-foreground",
                  )}
                >
                  {t(`newInstance.sources.${source}`)}
                </button>
              );
            })}
            <SlidingIndicator indicator={sourceIndicator} variant="underline" />
          </div>
        </div>

        <div role="tabpanel" className="flex min-h-0 flex-1 flex-col gap-4">
          {state.source === "launchers" ? (
            <LauncherImportBody
              wizard={launcherImport}
              onOpenInstance={(key) => openImportedInstance(key, closeModal)}
            />
          ) : isInstalling ? (
            <InstallView
              name={state.name.trim()}
              loader={state.loader}
              onCancel={() => installAbortRef.current?.abort()}
            />
          ) : isPicking ? (
            state.source === "community" ? (
              <CommunityBrowser
                isBusy={busy !== null}
                offlineProblem={communityOfflineProblem}
                onPick={(shared) => applySharedModpack(shared)}
                onOpenInstalled={openInstalled}
              />
            ) : state.source === "catalog" ? (
              <ModpackBrowser
                isBusy={busy === "modpack"}
                offlineReason={offlineReason}
                stage={modpackStage}
                progressPercent={downloadInfo?.progressPercent ?? 0}
                extractPercent={extractPercent}
                pending={catalogPack?.project}
                onPick={(project, version) =>
                  void pickModpack(project, version)
                }
              />
            ) : state.source === "code" ? (
              <CodeSource
                value={shareCode}
                own={ownModpacks}
                isBusy={busy === "code"}
                isBackendOnline={isBackendOnline && isInternetOnline}
                offlineReason={offlineReason}
                onChange={(value) => setShareCode(parsePackShareCode(value))}
                onSearch={() => void searchByCode()}
                onPickOwn={(pack) => applySharedModpack(pack, true)}
                onOpenInstalled={openInstalled}
              />
            ) : state.source === "file" ? (
              <FileSource
                isBusy={busy === "file"}
                progressPercent={extractPercent}
                onPick={async () => {
                  const filePaths = await api.other.openFileDialog(false, [
                    { name: "Modpack", extensions: ["zip", "mrpack"] },
                  ]);
                  if (!filePaths.length) return;
                  await importFromFile(filePaths[0]);
                }}
              />
            ) : serverMode === "modrinth" ? (
              <ServerDiscovery
                leading={serverSwitch}
                initialServer={pinnedServer}
                isBusy={busy === "modpack"}
                offlineReason={offlineReason}
                renderActions={(server) =>
                  busy === "modpack" && modpackStage ? (
                    <PackStageProgress
                      stage={modpackStage}
                      progressPercent={downloadInfo?.progressPercent ?? 0}
                      extractPercent={extractPercent}
                    />
                  ) : (
                    <Button
                      type="button"
                      className="h-9 w-full min-w-0"
                      disabled={busy !== null}
                      onClick={() => void pickModrinthServer(server)}
                    >
                      {busy === "modpack" ? (
                        <Loader2 className="animate-spin" />
                      ) : (
                        <HardDriveDownload />
                      )}
                      <Hint
                        content={t("servers.discover.pick")}
                        variant="text"
                        truncatedOnly
                      >
                        <span className="min-w-0 truncate">
                          {t("servers.discover.pick")}
                        </span>
                      </Hint>
                    </Button>
                  )
                }
              />
            ) : (
              <div className="flex min-h-0 flex-1 flex-col gap-4">
                <div className="flex shrink-0 items-center gap-2">
                  {serverSwitch}
                </div>
                <ServerSource
                  value={state.serverAddress}
                  probe={probe.probe}
                  known={knownServers}
                  isBusy={probe.probe.status === "probing"}
                  onChange={(value) =>
                    dispatch({ type: "setServerAddress", value })
                  }
                  onProbe={() => void probe.run(state.serverAddress)}
                  onUse={useServer}
                />
              </div>
            )
          ) : (
            <>
              <IdentityFields
                name={state.name}
                image={state.image}
                loader={state.loader}
                check={nameCheck}
                canEditImage={state.pack?.kind !== "share"}
                note={isLocked && !state.nameEdited ? undefined : folderNote}
                aside={serverChip}
                onNameChange={(value) => dispatch({ type: "setName", value })}
                onUseSuggestion={(value) =>
                  dispatch({ type: "setName", value })
                }
                onSubmit={() => {
                  if (blockers.length > 0) return;
                  void handleCreate();
                }}
                onPickImage={async () => {
                  const filePaths = await api.other.openFileDialog();
                  if (!filePaths.length) return;
                  setCropSource(filePaths[0]);
                }}
                onApplyImage={(blob) =>
                  dispatch({
                    type: "setImage",
                    value:
                      revokePreviousBlobUrl(
                        state.image,
                        URL.createObjectURL(blob),
                      ) ?? "",
                  })
                }
                onClearImage={() => dispatch({ type: "setImage", value: "" })}
              />

              {isLocked ? (
                <PackConfirm
                  state={state}
                  folderPath={folderPath}
                  warnings={warnings}
                  isBusy={busy !== null}
                  onRetryVersions={
                    state.pack?.importModpack
                      ? () => void retryPackVersions()
                      : undefined
                  }
                  onChangePack={modpack ? undefined : dropPack}
                  unknownJars={jarCheck.unknown}
                  installUnknown={installUnknown}
                  checkingJars={jarCheck.checking}
                  onToggleInstall={(key, install) =>
                    setInstallUnknown((current) => {
                      const next = new Set(current);
                      if (install) next.add(key);
                      else next.delete(key);
                      return next;
                    })
                  }
                  onToggleOptional={(key, enabled) =>
                    dispatch({
                      type: "setMods",
                      mods: setOptionalEnabled(
                        state.mods,
                        state.pack?.importModpack?.optional ?? [],
                        [key],
                        enabled,
                      ),
                    })
                  }
                  onSelectLoaderVersion={(id) => {
                    const version = state.loaderVersions.find(
                      (item) => item.id === id,
                    );
                    if (version) {
                      dispatch({ type: "selectLoaderVersion", version });
                    }
                  }}
                />
              ) : (
                <>
                  <CustomForm
                    state={state}
                    dispatch={dispatch}
                    catalog={catalog}
                    unavailableLoaders={unavailableLoaders}
                    language={settings.lang || "en"}
                    owned={owned}
                    unavailableReason={
                      offlineReason ??
                      (!isBackendOnline && loaderRequiresBackend(state.loader)
                        ? t("newInstance.blockers.backend")
                        : null)
                    }
                  />
                  {warnings.length > 0 && (
                    <ul className="flex shrink-0 flex-col gap-1">
                      {warnings.map((warning) => (
                        <li
                          key={warning}
                          className="flex min-w-0 items-center gap-2 text-body text-muted-foreground"
                        >
                          <TriangleAlert className="size-4 shrink-0 text-warning" />
                          <Hint content={warning} variant="text" truncatedOnly>
                            <span className="min-w-0 truncate">{warning}</span>
                          </Hint>
                        </li>
                      ))}
                    </ul>
                  )}
                </>
              )}
            </>
          )}
        </div>

        <footer className="flex shrink-0 items-center gap-2 border-t border-border pt-3">
          {state.source === "launchers" ? (
            <LauncherImportFooter wizard={launcherImport} onClose={closeModal} />
          ) : isInstalling ? (
            <>
              <Hint
                content={t("newInstance.installHint")}
                variant="text"
                truncatedOnly
              >
                <span className="min-w-0 flex-1 truncate text-body text-muted-foreground">
                  {t("newInstance.installHint")}
                </span>
              </Hint>
              <Button
                variant="outline"
                size="lg"
                onClick={() => {
                  openTaskCenter();
                  closeModal();
                }}
              >
                {t("newInstance.minimize")}
              </Button>
            </>
          ) : (
            <>
              <Hint
                content={(!isPicking && (blockerLabel || summary)) || undefined}
                variant="text"
                truncatedOnly
              >
                <span
                  className={cn(
                    "min-w-0 flex-1 truncate text-body",
                    blockerLabel ? "text-muted-foreground" : "text-faint",
                  )}
                >
                  {!isPicking && (blockerLabel || summary)}
                </span>
              </Hint>

              <Button variant="ghost" size="lg" onClick={closeModal}>
                {t("common.cancel")}
              </Button>

              {!isPicking && (
                <Button
                  size="lg"
                  disabled={blockers.length > 0}
                  onClick={() => void handleCreate()}
                >
                  {busy && <Loader2 className="animate-spin" />}
                  {t("newInstance.create")}
                </Button>
              )}
            </>
          )}
        </footer>
      </section>

      {cropSource && (
        <Suspense fallback={null}>
          <LazyImageCropper
            title={t("common.editingLogo")}
            image={cropSource}
            size={{ width: 256, height: 256 }}
            preview={{
              kind: "instance",
              name: state.name,
              loader: state.loader,
              version: state.minecraftVersion?.id,
            }}
            onClose={() => setCropSource("")}
            changeImage={async (url: string) => {
              dispatch({
                type: "setImage",
                value: revokePreviousBlobUrl(state.image, url) ?? "",
              });
            }}
          />
        </Suspense>
      )}

      {isBlockedOpen && blockedMods.length > 0 && (
        <BlockedMods
          mods={blockedMods}
          mcVersion={state.minecraftVersion?.id}
          loader={state.loader}
          onSubstitute={pendingModpack ? undefined : substituteFromModrinth}
          onClose={(resolved) => {
            setBlockedOpen(false);

            if (!resolved) {
              setPendingModpack(null);
              setBusy(null);
              setModpackStage(null);
              return;
            }

            setBlockedMods(resolved);

            if (pendingModpack) {
              const target = pendingModpack;
              setPendingModpack(null);

              const filePath = resolved[0]?.filePath;
              if (!filePath) {
                if (areBlockedModsReady(resolved)) {
                  toast.error(t("newInstance.modpackFileRequired"), {
                    description: t("newInstance.modpackFileRequiredHint"),
                  });
                }
                return;
              }

              const requestId = ++packRequestRef.current;
              setBusy("modpack");
              void readBlockedModpack(
                filePath,
                target.project,
                target.version,
                setModpackStage,
                setExtractPercent,
              )
                .then((result) => {
                  if (requestId !== packRequestRef.current) {
                    if (result.status === "ok") {
                      return discardTempPack(result.modpack.folderPath);
                    }
                    return;
                  }

                  return applyModpackResult(
                    result,
                    target.project,
                    target.version,
                  );
                })
                .finally(() => {
                  if (requestId !== packRequestRef.current) return;
                  setBusy(null);
                  setModpackStage(null);
                });
              return;
            }

            if (!areBlockedModsReady(resolved)) return;

            void runCreate(resolved);
          }}
        />
      )}
    </>
  );
}
