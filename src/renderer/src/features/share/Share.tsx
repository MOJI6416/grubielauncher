import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Collapse } from "@/components/ui/collapse";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { MODPACK_DESCRIPTION_MAX_CHARS } from "@/shared/config";
import {
  WORLDS_ROOT,
  hasPublishedWorld,
  splitWorldPaths,
} from "@/shared/worldPrivacy";
import { HelpHint } from "@renderer/components/layout/HelpHint";
import { Panel } from "@renderer/components/layout/Panel";
import { Confirmation } from "@renderer/components/Modals/Confirmation";
import { SubViewHeader } from "@renderer/features/settings/SettingsPrimitives";
import { Progress } from "@/components/ui/progress";
import { Hint } from "@renderer/components/Hint";
import { ILoader } from "@/types/Loader";
import type { IJarModSet } from "@/types/IVersion";
import { SelectPathsPanel } from "./SelectPaths";
import { applyUnpublish } from "./unpublish";
import { IModpack, IModpackUpdate } from "@/types/Backend";
import type { UploadFileProgress } from "@/types/Backend";
import {
  accountAtom,
  authDataAtom,
  isOwnerVersionAtom,
  networkAtom,
  pathsAtom,
  selectedVersionAtom,
  versionsAtom,
  versionServersAtom,
} from "@renderer/stores/atoms";
import { getDefaultStore, useAtom, useAtomValue, useSetAtom } from "jotai";
import {
  ArrowUpFromLine,
  Copy,
  FolderOpen,
  Link2,
  Loader2,
  Trash,
  TriangleAlert,
  PenLine,
  ListChecks,
} from "@/components/icons";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { formatBytes } from "@renderer/utilities/file";
import { buildPackShareUrl } from "@renderer/utilities/packShare";
import { getLocalPathFromFileUrl } from "@renderer/utilities/exportVersion";
import { toast } from "@renderer/utilities/toast";
import { cn } from "@/lib/utils";
import {
  emptyPublishSelection,
  findModpackOtherPaths,
  formatFileList,
  getPublishFields,
  isOtherOverLimit,
  localModsFailureFiles,
  LocalModsUploadError,
  orphanedPublishUploads,
  pickNewPublishDefaults,
  MAX_OTHER_ARCHIVE_BYTES,
  MAX_OTHER_BYTES,
  publishFailureChannels,
  publishReadiness,
  publishStagePercent,
  PublishRefusedError,
  refusedFileList,
  resolvePublishErrorCode,
  summarizePublish,
  countChangedMods,
  initialPublishDescription,
  uploadStagePercent,
  type PublishErrorCode,
  type PublishFieldId,
  type PublishSelection,
  type PublishStage,
  type PublishSummaryItem,
} from "@renderer/features/share/publishPlan";
import { PUBLISH_FIELD_LABEL_KEYS } from "@renderer/features/share/publishFields";

import { countContent } from "@renderer/features/instances/contentCounts";
import { applyJarModSet, countJarMods, jarModSetOf } from "@/shared/jarMods";
import {
  consumeRecentFailure,
  showFailureToast,
} from "@renderer/utilities/failures";
import { copyWithFeedback } from "@renderer/utilities/copyFeedback";
import {
  dismissPublishActivity,
  finishPublishActivity,
  publishActivityAtom,
  setPublishActivityProgress,
  startPublishActivity,
  type SharePublishProgress,
} from "./publishActivity";
import { announceShareCode } from "./publishPresence";
import { useRedact } from "@renderer/features/streamer/streamerMode";
import { withoutOverrides } from "@/shared/instanceSettings";
import { ignoreFailure } from "@renderer/utilities/ignoreFailure";
import { ownerRecordFor } from "@renderer/utilities/versionPure";
import { ILocalProject, ProjectType } from "@/types/ModManager";
import type { PublishedWorld, WorldPublishPlan } from "@/shared/worldSource";
import {
  adoptCatalogWorlds,
  listWorldSources,
  planPublishedWorlds,
} from "@renderer/features/worlds/catalogWorlds";
import { sharedRefOf } from "@renderer/features/sharedSettings/SharedSettingsCard";
import { readInstanceServers } from "@renderer/features/instances/instanceServers";
import {
  resolvePackShortCode,
  usePackShortCode,
} from "@renderer/utilities/packShortCode";
import { countFeature } from "@renderer/features/usage/usage";
const api = window.api;

export function Share({
  closeModal,
  modpack,
  shareType,
  diffenceUpdateData,
  onPublished,
}: {
  closeModal: () => void;
  modpack?: IModpack;
  shareType: "new" | "update";
  diffenceUpdateData: string;
  onPublished?: (shareCode: string) => void;
}) {
  const { t } = useTranslation();
  const redact = useRedact();
  const [isWorking, setIsLoading] = useState(false);
  const [workType, setLoadingType] = useState<"delete" | "size">();
  const [selectedVersion, setSelectedVersion] = useAtom(selectedVersionAtom);
  const instancePath = selectedVersion?.versionPath ?? "";
  const publishActivity = useAtomValue(publishActivityAtom)[instancePath];
  const isPublishing = publishActivity?.running === true;
  const publishProgress = publishActivity?.progress ?? null;
  const isLoading = isWorking || isPublishing;
  const loadingType = isPublishing ? "share" : workType;

  const [selection, setSelection] = useState<PublishSelection>(() =>
    emptyPublishSelection(),
  );
  const [isCatalogPublic, setIsCatalogPublic] = useState(
    () => modpack?.isPublic !== false,
  );
  const [isPublishBanned, setIsPublishBanned] = useState(false);
  const [publishBanReason, setPublishBanReason] = useState("");
  const [description, setDescription] = useState(() =>
    initialPublishDescription({
      mode: shareType,
      diff: diffenceUpdateData,
      published: modpack?.conf.description,
      local: selectedVersion?.version.description,
    }),
  );

  const [paths, setPaths] = useState<string[]>([]);
  const [view, setView] = useState<"plan" | "files">("plan");
  const [selectPathsFolder, setSelectPathsFolder] = useState<string>("");

  const [totalSize, setTotalSize] = useState(0);
  const [isExistsOptionsFile, setIsExistsOptionsFile] = useState(false);
  const [worldCount, setWorldCount] = useState<number | null>(null);
  const [worldSources, setWorldSources] = useState<PublishedWorld[]>([]);
  const [modpackOtherPaths, setModpackOtherPaths] = useState<string[]>([]);

  const [isNetwork] = useAtom(networkAtom);
  const [servers, setServers] = useAtom(versionServersAtom);
  const [publishServers, setPublishServers] = useState(servers);
  const [account] = useAtom(accountAtom);
  const setOwnerVersion = useSetAtom(isOwnerVersionAtom);
  const [globalPaths] = useAtom(pathsAtom);
  const setVersions = useSetAtom(versionsAtom);
  const [authData] = useAtom(authDataAtom);

  const [isConfirmingDelete, setIsConfirmingDelete] = useState(false);
  const defaultedFieldsRef = useRef(new Set<PublishFieldId>());
  const uploadProgressRef = useRef<UploadFileProgress | null>(null);
  const publishErrorRef = useRef<PublishErrorCode | null>(null);
  const publishFailureRef = useRef<unknown>(null);
  const publishCommittedRef = useRef(false);
  const progressRef = useRef<HTMLDivElement | null>(null);
  const publishStageRef = useRef<PublishStage | null>(null);

  useEffect(() => {
    if (!publishProgress) return;

    const scrollToProgress = () => {
      const viewport = progressRef.current?.closest(
        "[data-slot=scroll-area-viewport]",
      );
      if (viewport) viewport.scrollTop = viewport.scrollHeight;
    };

    scrollToProgress();
    const timer = window.setTimeout(scrollToProgress, 300);

    return () => window.clearTimeout(timer);
  }, [publishProgress]);

  useEffect(() => () => dismissPublishActivity(instancePath), [instancePath]);

  useEffect(() => {
    const token = account?.accessToken;
    const sub = authData?.sub;
    if (!token || !sub) return;

    let cancelled = false;
    api.backend.getUser(token, sub).then((user) => {
      if (cancelled || !user?.publishBanned) return;
      setIsPublishBanned(true);
      setPublishBanReason(user.publishBanReason ?? "");
      setIsCatalogPublic(false);
    });

    return () => {
      cancelled = true;
    };
  }, [account?.accessToken, authData?.sub]);

  useEffect(() => {
    let cancelled = false;

    const checkOptionsFile = async () => {
      if (!selectedVersion) {
        setIsExistsOptionsFile(false);
        return;
      }

      try {
        const optionsPath = await api.path.join(
          selectedVersion.versionPath,
          "options.txt",
        );
        const exists = await api.fs.pathExists(optionsPath);
        if (!cancelled) setIsExistsOptionsFile(!!exists);
      } catch {
        if (!cancelled) setIsExistsOptionsFile(false);
      }
    };

    checkOptionsFile();
    return () => {
      cancelled = true;
    };
  }, [selectedVersion]);

  useEffect(() => {
    setPaths(
      splitWorldPaths(selectedVersion?.version.loader.other?.paths || [])
        .otherPaths,
    );
  }, [selectedVersion]);

  useEffect(() => {
    let cancelled = false;

    const countWorlds = async () => {
      if (!selectedVersion) {
        setWorldCount(null);
        setWorldSources([]);
        return;
      }

      const [count, sources] = await Promise.all([
        api.worlds.count(selectedVersion.versionPath).catch(ignoreFailure),
        listWorldSources(selectedVersion.versionPath).catch(ignoreFailure),
      ]);
      if (cancelled) return;
      setWorldCount(count ?? null);
      setWorldSources(sources ?? []);
    };

    countWorlds();
    return () => {
      cancelled = true;
    };
  }, [selectedVersion]);

  const publishedOtherPaths = useMemo(
    () => modpack?.conf.loader.other?.paths || [],
    [modpack],
  );

  const publishedHasWorld = useMemo(
    () => hasPublishedWorld(modpack?.conf.loader.other),
    [modpack],
  );

  const nextOtherPaths = paths;

  const linkedWorldCount = worldSources.filter((world) => world.source).length;

  const archiveSourcePaths = useMemo(() => {
    if (!selection.world) return paths;
    if (!worldSources.some((world) => world.source)) {
      return [...paths, WORLDS_ROOT];
    }
    return [
      ...paths,
      ...worldSources
        .filter((world) => !world.source)
        .map((world) => `${WORLDS_ROOT}/${world.folder}`),
    ];
  }, [paths, selection.world, worldSources]);

  const isArchiveSelected = selection.other || selection.world;

  useEffect(() => {
    let cancelled = false;

    const fetchTotalSizes = async () => {
      if (
        !selectedVersion ||
        !isArchiveSelected ||
        archiveSourcePaths.length === 0
      ) {
        setTotalSize(0);
        return;
      }

      setIsLoading(true);
      setLoadingType("size");

      try {
        const versionPath = selectedVersion.versionPath;
        const fullPaths = await Promise.all(
          archiveSourcePaths.map((p) => api.path.join(versionPath, p)),
        );
        const sizes = await api.file.getTotalSizes(fullPaths);
        if (!cancelled) setTotalSize(sizes ?? 0);
      } catch {
        if (!cancelled) setTotalSize(0);
      } finally {
        if (!cancelled) {
          setIsLoading(false);
          setLoadingType(undefined);
        }
      }
    };

    fetchTotalSizes();
    return () => {
      cancelled = true;
    };
  }, [archiveSourcePaths, isArchiveSelected, selectedVersion]);

  useEffect(() => {
    if (!selectedVersion) return;
    let cancelled = false;
    setPublishServers(servers);
    void api.sharedSettings
      .ownServers(sharedRefOf(selectedVersion), servers)
      .then((own) => {
        if (!cancelled && own) setPublishServers(own);
      })
      .catch(ignoreFailure);
    return () => {
      cancelled = true;
    };
  }, [selectedVersion, servers]);

  const fields = useMemo(
    () =>
      getPublishFields({
        mode: shareType,
        diff: diffenceUpdateData,
        modsCount:
          countContent(selectedVersion?.version.loader.mods) +
          countJarMods(selectedVersion?.version),
        serversCount: publishServers.length,
        hasOptionsFile: isExistsOptionsFile,
        hasArguments: Boolean(
          selectedVersion?.version.runArguments?.jvm ||
            selectedVersion?.version.runArguments?.game,
        ),
        isOtherSelected: selection.other,
        hasWorlds: (worldCount ?? 0) > 0,
        publishedHasWorld,
      }),
    [
      diffenceUpdateData,
      isExistsOptionsFile,
      publishedHasWorld,
      selectedVersion,
      selection.other,
      publishServers.length,
      shareType,
      worldCount,
    ],
  );

  useEffect(() => {
    if (shareType !== "new" || !selectedVersion?.version.modpack) return;

    let cancelled = false;
    const versionPath = selectedVersion.versionPath;
    findModpackOtherPaths(async (relativePath) =>
      api.fs.pathExists(await api.path.join(versionPath, relativePath)),
    )
      .then((found) => {
        if (!cancelled) setModpackOtherPaths(found);
      })
      .catch(ignoreFailure);
    return () => {
      cancelled = true;
    };
  }, [selectedVersion, shareType]);

  useEffect(() => {
    if (shareType !== "new") return;

    const fresh = pickNewPublishDefaults(
      fields,
      defaultedFieldsRef.current,
      modpackOtherPaths.length > 0,
    );
    if (fresh.length === 0) return;

    for (const id of fresh) defaultedFieldsRef.current.add(id);
    if (fresh.includes("other")) {
      setPaths((prev) => (prev.length > 0 ? prev : modpackOtherPaths));
    }
    setSelection((prev) => {
      const next = { ...prev };
      for (const id of fresh) next[id] = true;
      return next;
    });
  }, [fields, modpackOtherPaths, shareType]);

  const isOverLimit = isOtherOverLimit(totalSize);

  const publishedDescription = modpack?.conf.description ?? "";
  const nextDescription = description
    .trim()
    .slice(0, MODPACK_DESCRIPTION_MAX_CHARS);
  const isDescriptionChanged = nextDescription !== publishedDescription;

  const summary = useMemo(
    () =>
      summarizePublish({
        mode: shareType,
        fields,
        selection,
        publishedOtherPaths,
        publishedOtherSize: modpack?.conf.loader.other?.size || 0,
        nextOtherPaths,
        nextOtherSize: totalSize,
        publishedHasWorld,
        isCatalogPublicChanged:
          isCatalogPublic !== (modpack?.isPublic !== false),
        isDescriptionChanged,
      }),
    [
      fields,
      isCatalogPublic,
      isDescriptionChanged,
      modpack,
      nextOtherPaths,
      publishedHasWorld,
      publishedOtherPaths,
      selection,
      shareType,
      totalSize,
    ],
  );

  const readiness = useMemo(
    () =>
      publishReadiness({
        mode: shareType,
        diff: diffenceUpdateData,
        selection,
        publishedOtherPaths,
        publishedOtherSize: modpack?.conf.loader.other?.size || 0,
        nextOtherPaths,
        nextOtherSize: totalSize,
        publishedHasWorld,
        isCatalogPublicChanged:
          isCatalogPublic !== (modpack?.isPublic !== false),
        isDescriptionChanged,
        selectedCount: summary.length,
      }),
    [
      diffenceUpdateData,
      isCatalogPublic,
      isDescriptionChanged,
      modpack,
      nextOtherPaths,
      publishedHasWorld,
      publishedOtherPaths,
      selection,
      shareType,
      summary.length,
      totalSize,
    ],
  );

  const sizeLabels = useMemo(
    () => [
      t("sizes.0"),
      t("sizes.1"),
      t("sizes.2"),
      t("sizes.3"),
      t("sizes.4"),
    ],
    [t],
  );

  function fieldLabel(id: PublishFieldId) {
    return t(PUBLISH_FIELD_LABEL_KEYS[id]);
  }

  function partLabel(item: PublishSummaryItem): string {
    switch (item) {
      case "name":
        return t("share.publish.parts.name");
      case "logo":
        return t("share.publish.parts.logo");
      case "mods":
        return t("share.publish.parts.mods");
      case "servers":
        return t("share.publish.parts.servers");
      case "options":
        return t("share.publish.parts.options");
      case "arguments":
        return t("share.publish.parts.arguments");
      case "world":
        return t("share.publish.parts.world");
      case "other":
        return t("share.publish.parts.other");
      case "loader":
        return t("share.publish.parts.loader");
      case "description":
        return t("share.publish.parts.description");
      default:
        return t("share.publish.parts.visibility");
    }
  }

  function fieldMeta(id: PublishFieldId): string {
    switch (id) {
      case "name":
        return selectedVersion?.version.name || "";
      case "mods":
        if (shareType === "update") {
          const changed = countChangedMods(
            modpack?.conf.loader.mods ?? [],
            selectedVersion?.version.loader.mods ?? [],
          );
          return changed > 0 ? String(changed) : "";
        }
        return String(
          countContent(selectedVersion?.version.loader.mods) +
            countJarMods(selectedVersion?.version),
        );
      case "servers":
        return String(publishServers.length);
      case "options":
        return "options.txt";
      case "world":
        return worldCount ? String(worldCount) : "";
      case "loader":
        return selectedVersion?.version.loader.version?.id || "";
      case "other":
        return paths.length > 0
          ? totalSize > 0
            ? `${paths.length} · ${formatBytes(totalSize, sizeLabels, 1)}`
            : String(paths.length)
          : "";
      default:
        return "";
    }
  }

  function localOtherPaths() {
    return splitWorldPaths(selectedVersion?.version.loader.other?.paths || [])
      .otherPaths;
  }

  function toggleField(id: PublishFieldId, value: boolean) {
    setSelection((prev) => ({ ...prev, [id]: value }));
    if (id === "other" && value && paths.length === 0) {
      setPaths(localOtherPaths());
    }
  }

  function openOtherFilesSelector() {
    if (!selectedVersion) return;

    if (paths.length === 0) {
      setPaths(localOtherPaths());
    }
    setSelectPathsFolder(selectedVersion.versionPath);
    setView("files");
  }

  function handleSelectedOtherPaths(selectedPaths: string[]) {
    const nextPaths = splitWorldPaths(selectedPaths).otherPaths;
    const hadPublishedOther =
      shareType === "update" &&
      !!modpack?.conf.loader.other &&
      ((modpack.conf.loader.other.paths?.length || 0) > 0 ||
        (modpack.conf.loader.other.size || 0) > 0);

    setPaths(nextPaths);
    setSelection((prev) => ({
      ...prev,
      other: nextPaths.length > 0 || hadPublishedOther,
    }));
    uploadProgressRef.current = null;
    dismissPublishActivity(instancePath);
    setView("plan");
  }

  function updatePublishProgress(progress: SharePublishProgress) {
    if (progress.stage !== "error") publishStageRef.current = progress.stage;
    setPublishActivityProgress(instancePath, () => progress);
  }

  function trackUpload(id: string) {
    return api.backend.onUploadFileProgress((progress) => {
      if (progress.id !== id) return;
      uploadProgressRef.current = progress;
      setPublishActivityProgress(instancePath, (current) =>
        current?.stage === "uploadingOther"
          ? {
              ...current,
              percent: uploadStagePercent(progress.percent),
              loaded: progress.loaded,
              total: progress.total,
              statusCode: progress.statusCode,
              errorCode:
                progress.status === "error" && progress.statusCode === 413
                  ? "payloadTooLarge"
                  : current.errorCode,
            }
          : current,
      );
    });
  }

  function isStillSelected() {
    return (
      getDefaultStore().get(selectedVersionAtom)?.versionPath === instancePath
    );
  }

  function listedInstance() {
    return getDefaultStore()
      .get(versionsAtom)
      .find((item) => item.version.name === selectedVersion?.version.name);
  }

  function getPublishErrorToast(errorCode: PublishErrorCode | null) {
    if (errorCode === "payloadTooLarge")
      return t("share.uploadPayloadTooLarge");
    if (errorCode === "limitExceeded") return t("share.limitExceeded");
    if (errorCode === "sourceTooLarge") return t("share.sourceTooLarge");
    if (errorCode === "sizeUnknown") return t("share.sizeUnknown");
    if (errorCode === "uploadFailed") return t("share.uploadFailedDescription");
    if (errorCode === "logoFailed") return t("share.logoFailed");
    if (errorCode === "nameTaken") return t("share.nameTaken");
    if (errorCode === "localMods") return t("share.localModsFailed");
    if (errorCode === "infected") return t("share.publishInfected");
    if (errorCode === "scanUnavailable")
      return t("share.publishScanUnavailable");
    if (errorCode === "filesMissing" || errorCode === "scanTooLarge") {
      return t("share.publishRefused");
    }
    return t("versions.publishError");
  }

  function refusalErrorText(errorCode: PublishErrorCode, error: unknown) {
    const files = refusedFileList(error);
    if (!files) return undefined;
    if (errorCode === "infected") {
      return t("share.publishErrors.infectedFiles", { files });
    }
    if (errorCode === "filesMissing") {
      return t("share.publishErrors.filesMissingFiles", { files });
    }
    if (errorCode === "scanTooLarge") {
      return t("share.publishErrors.scanTooLargeFiles", { files });
    }
    return undefined;
  }

  function publishFailureDetail(errorCode: PublishErrorCode, error: unknown) {
    return errorCode === "localMods"
      ? localModsErrorText(error)
      : refusalErrorText(errorCode, error);
  }

  function localModsErrorText(error: unknown): string | undefined {
    const files = localModsFailureFiles(error);
    if (!files) return undefined;

    return [
      files.missing.length > 0
        ? t("share.publishErrors.localModsMissing", {
            files: formatFileList(files.missing),
          })
        : "",
      files.failed.length > 0
        ? t("share.publishErrors.localModsRejected", {
            files: formatFileList(files.failed),
          })
        : "",
    ]
      .filter(Boolean)
      .join("\n");
  }

  function showPublishFailure(errorCode: PublishErrorCode, error: unknown) {
    const detail = publishFailureDetail(errorCode, error);
    showFailureToast(getPublishErrorToast(errorCode), error, {
      channels: publishFailureChannels(errorCode, error),
      subject: selectedVersion?.version.name,
      description: detail ? publishErrorText(errorCode) : undefined,
      details: detail,
      fallbackDescription:
        errorCode === "nameTaken"
          ? t("share.nameTakenHint")
          : errorCode === "generic"
            ? undefined
            : publishErrorText(errorCode),
    });
  }

  function publishErrorText(errorCode: PublishErrorCode) {
    switch (errorCode) {
      case "payloadTooLarge":
        return t("share.publishErrors.payloadTooLarge");
      case "limitExceeded":
        return t("share.publishErrors.limitExceeded");
      case "sourceTooLarge":
        return t("share.publishErrors.sourceTooLarge");
      case "sizeUnknown":
        return t("share.publishErrors.sizeUnknown");
      case "uploadFailed":
        return t("share.publishErrors.uploadFailed");
      case "logoFailed":
        return t("share.publishErrors.logoFailed");
      case "localMods":
        return t("share.publishErrors.localMods");
      case "infected":
        return t("share.publishErrors.infected");
      case "filesMissing":
        return t("share.publishErrors.filesMissing");
      case "scanTooLarge":
        return t("share.publishErrors.scanTooLarge");
      case "scanUnavailable":
        return t("share.publishErrors.scanUnavailable");
      default:
        return t("share.publishErrors.generic");
    }
  }

  function stageText(stage: PublishStage) {
    switch (stage) {
      case "creatingShare":
        return t("share.publishProgress.creatingShare");
      case "uploadingMods":
        return t("share.publishProgress.uploadingMods");
      case "preparingArchive":
        return t("share.publishProgress.preparingArchive");
      case "archivingOther":
        return t("share.publishProgress.archivingOther");
      case "uploadingOther":
        return t("share.publishProgress.uploadingOther");
      case "uploadingLogo":
        return t("share.publishProgress.uploadingLogo");
      case "publishing":
        return t("share.publishProgress.publishing");
      case "saving":
        return t("share.publishProgress.saving");
      case "completed":
        return t("share.publishProgress.completed");
      default:
        return t("share.publishProgress.error");
    }
  }

  async function updateShare(silentMode = false, shareCode: string) {
    if (!selectedVersion || !account || !authData) return false;

    const versionPath = selectedVersion.versionPath;
    if (!silentMode && !startPublishActivity(instancePath)) return false;

    if (selection.world) {
      await adoptCatalogWorlds(selectedVersion).catch(ignoreFailure);
    }

    let mods = [...selectedVersion.version.loader.mods];
    let jar: IJarModSet | null = null;
    let shouldUpdateLocalMods = false;
    let shouldUpdateLocalOther = false;
    let shouldUpdateLocalImage = false;
    let uploadedOtherUrl: string | null = null;
    let uploadedImageUrl: string | null = null;
    let isRemoteCommitted = false;

    try {
      publishErrorRef.current = null;
      publishFailureRef.current = null;
      publishCommittedRef.current = false;
      let options = "";
      if (selection.options) {
        const optionsPath = await api.path.join(versionPath, "options.txt");
        try {
          options = await api.fs.readFile(optionsPath, "utf-8");
        } catch {}
      }

      let isUpdateVersionLocal = false;
      const nextBuild = silentMode
        ? selectedVersion.version.build || 0
        : (selectedVersion.version.build || 0) + 1;

      if (selection.mods) {
        updatePublishProgress({
          stage: "uploadingMods",
          percent: publishStagePercent("uploadingMods"),
        });
        const result = await api.version.share.uploadMods(
          account.accessToken!,
          {
            ...selectedVersion.version,
            shareCode,
          },
        );
        if (!result.success) {
          throw new LocalModsUploadError(result.failures ?? []);
        }
        mods = result.mods;

        jar = await api.version.share.uploadJarMods(
          account.accessToken!,
          versionPath,
          shareCode,
          jarModSetOf(selectedVersion.version),
        );
        if (!jar) throw new Error("jar mods upload failed");
        shouldUpdateLocalMods = true;
      }

      let other: ILoader["other"] | null = null;

      const worldPlan: WorldPublishPlan | null = selection.world
        ? await planPublishedWorlds(versionPath)
        : null;
      const archivePaths =
        worldPlan && worldPlan.links.length > 0
          ? [
              ...paths,
              ...worldPlan.archiveFolders.map(
                (folder) => `${WORLDS_ROOT}/${folder}`,
              ),
            ]
          : archiveSourcePaths;
      const archiveHasWorld =
        selection.world &&
        (!worldPlan ||
          worldPlan.links.length === 0 ||
          worldPlan.archiveFolders.length > 0);

      if (isArchiveSelected) {
        other = { paths: [], url: "", size: 0 };

        const serverOverridesPath = await api.path.join(
          versionPath,
          "storage",
          "server-overrides",
        );
        const hasServerOverrides = await api.fs.pathExists(serverOverridesPath);

        if (archivePaths.length > 0 || hasServerOverrides) {
          updatePublishProgress({
            stage: "preparingArchive",
            percent: publishStagePercent("preparingArchive"),
          });
          const validPaths = await Promise.all(
            archivePaths.map((p) => api.path.join(versionPath, p)),
          );
          if (hasServerOverrides) validPaths.push(serverOverridesPath);

          const computedTotalSize = await api.file.getTotalSizes(validPaths);
          if (
            computedTotalSize !== null &&
            computedTotalSize > MAX_OTHER_BYTES
          ) {
            throw new Error("source_too_large");
          }

          const tmpZipPath = await api.path.join(
            await api.other.getPath("temp"),
            `other_${shareCode}_${Date.now()}.zip`,
          );

          updatePublishProgress({
            stage: "archivingOther",
            percent: publishStagePercent("archivingOther"),
            total: computedTotalSize ?? undefined,
          });
          if (
            !(await api.file.archiveForPublish(
              validPaths,
              tmpZipPath,
              versionPath,
            ))
          ) {
            throw new Error("upload_failed");
          }

          const archiveSize = await api.file.getTotalSizes([tmpZipPath]);
          if (archiveSize === null && computedTotalSize === null) {
            await api.fs.rimraf(tmpZipPath);
            throw new Error("size_unknown");
          }
          if (archiveSize !== null && archiveSize > MAX_OTHER_ARCHIVE_BYTES) {
            await api.fs.rimraf(tmpZipPath);
            throw new Error("limit_exceeded");
          }

          const progressId = `other-${shareCode}-${Date.now()}`;
          const initialUploadProgress: UploadFileProgress = {
            id: progressId,
            status: "preparing",
            loaded: 0,
            total: computedTotalSize ?? 0,
            percent: 0,
          };
          uploadProgressRef.current = initialUploadProgress;
          updatePublishProgress({
            stage: "uploadingOther",
            percent: publishStagePercent("uploadingOther"),
            loaded: 0,
            total: computedTotalSize ?? undefined,
          });

          const stopTracking = trackUpload(progressId);
          const url = await api.backend
            .uploadFileFromPath(
              account.accessToken!,
              tmpZipPath,
              undefined,
              `modpacks/${shareCode}`,
              progressId,
              true,
            )
            .finally(stopTracking);

          await api.fs.rimraf(tmpZipPath);

          if (!url) {
            if (uploadProgressRef.current?.statusCode === 413) {
              throw new Error("payload_too_large");
            }
            throw new Error("upload_failed");
          }

          uploadedOtherUrl = url;
          other = {
            paths: nextOtherPaths,
            url,
            size: computedTotalSize ?? archiveSize ?? 0,
            ...(archiveHasWorld ? { world: true } : {}),
          };
        }

        shouldUpdateLocalOther = true;
      }

      let updateImage = selectedVersion.version.image;
      if ((selection.logo || silentMode) && selectedVersion.version.image) {
        updatePublishProgress({
          stage: "uploadingLogo",
          percent: publishStagePercent("uploadingLogo"),
        });
        const tmpPath = await api.path.join(
          await api.other.getPath("temp"),
          `logo_${shareCode}.png`,
        );

        if (selectedVersion.version.image.startsWith("file://")) {
          if (
            !(await api.fs.copy(
              getLocalPathFromFileUrl(selectedVersion.version.image),
              tmpPath,
            ))
          ) {
            throw new Error("logo_failed");
          }
        } else if (
          !(await api.file.download(
            [
              {
                url: selectedVersion.version.image,
                destination: tmpPath,
                group: "other",
              },
            ],
            1,
          ))
        ) {
          throw new Error("logo_failed");
        }

        const upload = await api.backend.uploadFileFromPath(
          account.accessToken!,
          tmpPath,
          undefined,
          `modpacks/${shareCode}`,
        );

        await api.fs.rimraf(tmpPath);

        if (!upload) {
          if (uploadProgressRef.current?.statusCode === 413) {
            throw new Error("payload_too_large");
          }
          throw new Error("logo_failed");
        }

        updateImage = upload;
        uploadedImageUrl = upload;
        shouldUpdateLocalImage = true;
      }

      const sentServers = selection.servers
        ? await api.sharedSettings.ownServers(
            sharedRefOf(selectedVersion),
            servers,
          )
        : null;
      if (selection.servers && !sentServers) {
        throw new Error("servers_not_filtered");
      }

      const publishedMods = modpack?.conf.loader.mods ?? [];
      const isWorldEntry = (mod: ILocalProject) =>
        mod.projectType === ProjectType.WORLD;
      const sentMods =
        selection.mods || worldPlan
          ? [
              ...(selection.mods ? mods : publishedMods).filter(
                (mod) => !isWorldEntry(mod),
              ),
              ...(worldPlan
                ? worldPlan.links.map((link) => link.entry)
                : publishedMods.filter(isWorldEntry)),
            ]
          : null;

      const update: IModpackUpdate = {
        build: nextBuild,
        name: selection.name ? selectedVersion.version.name : null,
        description:
          isDescriptionChanged || silentMode ? nextDescription : null,
        mods: sentMods,
        servers: sentServers,
        options: selection.options ? options : null,
        runArguments:
          selection.arguments && selectedVersion.version.runArguments
            ? selectedVersion.version.runArguments
            : null,
        other: isArchiveSelected ? other : null,
        loaderVersion: selection.loader
          ? (selectedVersion.version.loader.version ?? null)
          : null,
        jar,
        image: selection.logo || silentMode ? updateImage : null,
        quickServer: selection.servers
          ? selectedVersion.version.quickServer || ""
          : null,
        isPublic: isCatalogPublic,
      };

      updatePublishProgress({
        stage: "publishing",
        percent: publishStagePercent("publishing"),
      });
      const isUpdated = await api.backend.updateModpack(
        account.accessToken!,
        shareCode,
        update,
      );
      if (isUpdated !== true) {
        if (isUpdated && typeof isUpdated === "object") {
          throw new PublishRefusedError(isUpdated.refused);
        }
        throw new Error("not updated");
      }
      isRemoteCommitted = true;
      publishCommittedRef.current = true;

      selectedVersion.version.description = nextDescription;
      if (shouldUpdateLocalMods) {
        selectedVersion.version.loader.mods = mods;
        if (jar) applyJarModSet(selectedVersion.version, jar);
      }
      if (shouldUpdateLocalOther) {
        if (other) selectedVersion.version.loader.other = other;
        else delete selectedVersion.version.loader.other;
      }
      if (shouldUpdateLocalImage) selectedVersion.version.image = updateImage;

      selectedVersion.version.build = nextBuild;
      isUpdateVersionLocal = true;

      const listed = listedInstance();
      if (listed) {
        listed.version.build = nextBuild;
        listed.version.description = nextDescription;
        if (shouldUpdateLocalMods) {
          listed.version.loader.mods = mods;
          if (jar) applyJarModSet(listed.version, jar);
        }
        if (shouldUpdateLocalOther) {
          if (other) listed.version.loader.other = other;
          else delete listed.version.loader.other;
        }
        if (shouldUpdateLocalImage) listed.version.image = updateImage;
        setVersions((previous) => [...previous]);
      }

      if (isUpdateVersionLocal) {
        updatePublishProgress({
          stage: "saving",
          percent: publishStagePercent("saving"),
        });
        if (!(await selectedVersion.save())) {
          throw new Error("conf_not_saved");
        }
        if (isStillSelected()) setSelectedVersion(selectedVersion);
      }

      updatePublishProgress({
        stage: "completed",
        percent: publishStagePercent("completed"),
      });
      if (!silentMode) {
        toast.success(t("versions.published"), {
          subject: selectedVersion.version.name,
        });
        if (isStillSelected()) onPublished?.(shareCode);
      }
      return true;
    } catch (error) {
      const errorCode = resolvePublishErrorCode(error);
      publishErrorRef.current = errorCode;
      publishFailureRef.current = error;
      updatePublishProgress({
        stage: "error",
        percent: 100,
        errorCode,
        errorDetail: publishFailureDetail(errorCode, error),
        statusCode: uploadProgressRef.current?.statusCode,
        failedStage: publishStageRef.current ?? undefined,
      });
      for (const uploaded of orphanedPublishUploads({
        isRemoteCommitted,
        otherUrl: uploadedOtherUrl,
        imageUrl: uploadedImageUrl,
      })) {
        await api.backend
          .deleteFile(account.accessToken!, uploaded)
          .catch(ignoreFailure);
      }
      if (!silentMode) showPublishFailure(errorCode, error);
      return false;
    } finally {
      if (!silentMode) finishPublishActivity(instancePath);
    }
  }

  const handleDelete = useCallback(async () => {
    if (
      !selectedVersion ||
      !account ||
      !selectedVersion.version.shareCode ||
      !authData
    )
      return;

    setIsLoading(true);
    setLoadingType("delete");

    const result = await api.backend.deleteModpack(
      account.accessToken!,
      selectedVersion.version.shareCode,
    );

    if (!result) {
      showFailureToast(t("ownModpacks.deleteError"), undefined, {
        subject: selectedVersion.version.name,
        channels: ["backend:deleteModpack"],
      });

      setIsLoading(false);
      setLoadingType(undefined);
      return;
    }

    const shareCode = selectedVersion.version.shareCode;
    const listed = getDefaultStore()
      .get(versionsAtom)
      .find(
        (item) =>
          item.version.name === selectedVersion.version.name &&
          item.version.shareCode === shareCode,
      );

    applyUnpublish(selectedVersion.version, shareCode);
    if (listed && listed !== selectedVersion) {
      applyUnpublish(listed.version, shareCode);
    }

    const isConfSaved = await selectedVersion.save();
    announceShareCode(selectedVersion.version.name, "");

    if (listed) setVersions((previous) => [...previous]);

    setIsLoading(false);
    setLoadingType(undefined);

    closeModal();

    if (!isConfSaved) {
      showFailureToast(t("versions.updateError"), undefined, {
        subject: selectedVersion.version.name,
        channels: ["version:save"],
      });
      return;
    }

    countFeature("modpack.unpublish");
    toast.success(t("ownModpacks.deleted"), {
      subject: selectedVersion.version.name,
    });
  }, [selectedVersion, account, authData, setVersions, closeModal, t]);

  async function handlePublish() {
    if (!selectedVersion || !account || !authData) return;

    if (shareType === "update" && selectedVersion.version.shareCode) {
      const isUpdated = await updateShare(
        false,
        selectedVersion.version.shareCode,
      );
      if (isUpdated) {
        countFeature("modpack.republish");
        if (isStillSelected()) closeModal();
      }
      return;
    }

    if (!startPublishActivity(instancePath)) return;

    let createdShareCode: string | null = null;
    let isPublished = false;
    try {
      publishErrorRef.current = null;
      publishFailureRef.current = null;
      publishCommittedRef.current = false;
      updatePublishProgress({
        stage: "creatingShare",
        percent: publishStagePercent("creatingShare"),
      });

      const shareCode = await api.backend.shareModpack(account.accessToken!, {
        isPublic: isCatalogPublic,
        conf: {
          ...withoutOverrides({
            ...selectedVersion.version,
            optifine: undefined,
          }),
          description: nextDescription,
          loader: {
            ...selectedVersion.version.loader,
            mods: [],
          },
          servers: [],
          options: "",
          runArguments: {
            game: "",
            jvm: "",
          },
          image: "",
          quickServer: "",
        },
      });

      if (!shareCode) {
        const nameConflict = consumeRecentFailure({
          channels: ["backend:shareModpack"],
          status: 409,
        });
        throw new Error(nameConflict ? "name_taken" : "not share code");
      }
      createdShareCode = shareCode;

      const isUpdated = await updateShare(true, shareCode);
      if (!isUpdated) throw new Error("not updated");

      const listed = listedInstance();
      const previousShareCode = selectedVersion.version.shareCode;
      const previousShortCode = selectedVersion.version.shortCode;
      const previousOwner = {
        owner: selectedVersion.version.owner,
        ownerId: selectedVersion.version.ownerId,
      };
      const publisher = ownerRecordFor(account);
      const shortCode =
        (await resolvePackShortCode(shareCode).catch(ignoreFailure)) ||
        undefined;
      selectedVersion.version.shareCode = shareCode;
      selectedVersion.version.shortCode = shortCode;
      Object.assign(selectedVersion.version, publisher);
      if (listed) {
        listed.version.shareCode = shareCode;
        listed.version.shortCode = shortCode;
        Object.assign(listed.version, publisher);
        setVersions((previous) => [...previous]);
      }

      if (!(await selectedVersion.save())) {
        selectedVersion.version.shareCode = previousShareCode;
        selectedVersion.version.shortCode = previousShortCode;
        Object.assign(selectedVersion.version, previousOwner);
        if (listed) {
          listed.version.shareCode = previousShareCode;
          listed.version.shortCode = previousShortCode;
          Object.assign(listed.version, previousOwner);
          setVersions((previous) => [...previous]);
        }
        throw new Error("conf_not_saved");
      }

      if (isStillSelected()) {
        setOwnerVersion(true);
        setSelectedVersion(selectedVersion);
      }
      const released = await api.sharedSettings
        .release(sharedRefOf(selectedVersion))
        .catch(ignoreFailure);
      if (released) {
        const own = await readInstanceServers(selectedVersion.versionPath);
        if (own && isStillSelected()) setServers(own);
      }
      announceShareCode(selectedVersion.version.name, shareCode);
      if (isStillSelected()) onPublished?.(shareCode);
      void copyWithFeedback(buildPackShareUrl(shortCode || shareCode));

      countFeature("modpack.publish");
      toast.success(t("versions.published"), {
        subject: selectedVersion.version.name,
      });
      isPublished = true;
    } catch (error) {
      if (createdShareCode && publishCommittedRef.current) {
        await api.backend
          .deleteModpack(account.accessToken!, createdShareCode)
          .catch(ignoreFailure);
      }
      const cause = publishFailureRef.current ?? error;
      const errorCode =
        publishErrorRef.current || resolvePublishErrorCode(cause);
      showPublishFailure(errorCode, cause);
      if (publishFailureRef.current === null) {
        updatePublishProgress({
          stage: "error",
          percent: 100,
          errorCode,
          errorDetail:
            errorCode === "nameTaken" ? t("share.nameTakenHint") : undefined,
          failedStage: publishStageRef.current ?? undefined,
        });
      }
    } finally {
      finishPublishActivity(instancePath);
      if (isPublished && isStillSelected()) closeModal();
    }
  }

  const shortCode = usePackShortCode(
    selectedVersion?.version.shareCode,
    selectedVersion?.version.shortCode,
  );
  const shareUrl = selectedVersion?.version.shareCode
    ? buildPackShareUrl(shortCode || selectedVersion.version.shareCode)
    : "";

  const isPublishDisabled =
    isLoading || !isNetwork || isOverLimit || readiness !== "ready";

  const title =
    shareType === "new" ? t("versions.share") : t("versions.publish");

  if (view === "files" && selectedVersion) {
    return (
      <div className="flex h-full min-h-0 flex-col">
        <SubViewHeader
          parent={title}
          title={t("share.publish.filesTitle")}
          onBack={() => setView("plan")}
        />
        <Panel className="min-h-0 flex-1">
          <SelectPathsPanel
            loader={selectedVersion.version.loader.name}
            version={selectedVersion.version.version.id}
            pathFolder={
              selectPathsFolder ||
              (globalPaths?.minecraft
                ? globalPaths.minecraft
                : selectedVersion.versionPath)
            }
            selectedPaths={paths}
            onCancel={() => setView("plan")}
            onApply={handleSelectedOtherPaths}
          />
        </Panel>
      </div>
    );
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <SubViewHeader
        parent={selectedVersion?.version.name ?? t("versions.shareOptions")}
        title={title}
        onBack={() => {
          if (!isLoading) closeModal();
        }}
      />

      <div className="flex min-h-0 flex-1 gap-4">
        <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-4">
          <Panel
            icon={ListChecks}
            title={
              shareType === "update"
                ? t("share.publish.whatUpdateTitle")
                : t("share.publish.whatTitle")
            }
            className="min-h-0 shrink"
            bodyClassName="flex flex-col gap-2 overflow-y-auto px-2 pb-3"
          >
            <div className="grid gap-px">
              {fields.map((field) => {
                const meta = fieldMeta(field.id);
                const isChecked = field.available && selection[field.id];

                return (
                  <div
                    key={field.id}
                    className={cn(
                      "flex h-10 items-center gap-3 rounded-lg px-3 text-sm transition-colors",
                      field.available || field.id === "other"
                        ? "hover:bg-row-hover"
                        : "opacity-45",
                    )}
                  >
                    <Checkbox
                      id={`publish-${field.id}`}
                      checked={isChecked}
                      disabled={!field.available || isLoading}
                      onCheckedChange={(checked) =>
                        toggleField(field.id, checked === true)
                      }
                    />
                    <Hint
                      content={fieldLabel(field.id)}
                      variant="text"
                      truncatedOnly
                    >
                      <label
                        htmlFor={`publish-${field.id}`}
                        className="min-w-0 flex-1 truncate"
                      >
                        {fieldLabel(field.id)}
                      </label>
                    </Hint>

                    {field.available && meta && (
                      <span className="shrink-0 text-xs text-faint tabular-nums">
                        {meta}
                      </span>
                    )}
                    {!field.available && field.id !== "other" && (
                      <span className="shrink-0 text-xs text-faint">
                        {shareType === "update"
                          ? t("share.publish.unavailableUpdate")
                          : t("share.publish.unavailableNew")}
                      </span>
                    )}

                    {field.id === "other" && (
                      <Hint content={t("share.publish.chooseFiles")}>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          aria-label={t("share.publish.chooseFiles")}
                          disabled={isLoading}
                          onClick={openOtherFilesSelector}
                        >
                          {isLoading && loadingType === "size" ? (
                            <Loader2 className="animate-spin" />
                          ) : (
                            <FolderOpen />
                          )}
                        </Button>
                      </Hint>
                    )}
                  </div>
                );
              })}
            </div>

            {isOverLimit && (
              <p className="flex items-start gap-2 rounded-lg bg-destructive/10 px-3 py-2 text-xs text-destructive">
                <TriangleAlert className="mt-px size-3.5 shrink-0" />
                {t("share.publish.overLimit")}
              </p>
            )}

            {selection.world && (
              <p className="px-3 text-xs text-muted-foreground">
                {t("share.publish.worldPrivacyHint")}
              </p>
            )}

            {selection.world && linkedWorldCount > 0 && (
              <p className="px-3 text-xs text-muted-foreground">
                {t("share.publish.worldLinksHint", {
                  value: linkedWorldCount,
                })}
              </p>
            )}

            {publishedHasWorld && selection.other && !selection.world && (
              <p className="flex items-start gap-2 rounded-lg bg-warning/10 px-3 py-2 text-xs text-warning">
                <TriangleAlert className="mt-px size-3.5 shrink-0" />
                {t("share.publish.worldWillBeRemoved")}
              </p>
            )}

            {selection.other &&
              (selectedVersion?.version.downloadedVersion ||
                (selectedVersion?.version.loader.mods.length ?? 0) > 0) && (
                <p className="px-3 text-xs text-muted-foreground">
                  {t("share.downloadedOtherFilesHint")}
                </p>
              )}
          </Panel>
        </div>

        <div className="flex min-h-0 w-[320px] shrink-0 flex-col gap-4">
          <Panel
            icon={PenLine}
            title={t("share.description.label")}
            action={
              <span className="text-xs text-faint tabular-nums">
                {nextDescription.length}/{MODPACK_DESCRIPTION_MAX_CHARS}
              </span>
            }
            className="shrink-0"
            bodyClassName="flex flex-col gap-3 px-4 pb-4"
          >
            <Textarea
              id="publish-description"
              aria-label={t("share.description.label")}
              value={description}
              disabled={isLoading}
              maxLength={MODPACK_DESCRIPTION_MAX_CHARS}
              spellCheck={false}
              placeholder={t("share.description.placeholder")}
              onChange={(event) => setDescription(event.target.value)}
              className="max-h-24 min-h-16 resize-none text-sm"
            />

            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <p className="text-sm">{t("share.catalogPublic")}</p>
                  {!isPublishBanned && (
                    <HelpHint content={t("share.catalogPublicDescription")} />
                  )}
                </div>
                {isPublishBanned && (
                  <p className="text-xs text-muted-foreground">
                    {t("share.catalogPublicBanned")}
                  </p>
                )}
                {isPublishBanned && publishBanReason && (
                  <p className="text-xs text-warning">
                    {t("ownModpacks.publishBanReason", {
                      reason: publishBanReason,
                    })}
                  </p>
                )}
              </div>
              <Switch
                checked={isCatalogPublic && !isPublishBanned}
                disabled={isLoading || isPublishBanned}
                aria-label={t("share.catalogPublic")}
                onCheckedChange={setIsCatalogPublic}
              />
            </div>
          </Panel>

          <Panel className="shrink-0" bodyClassName="flex flex-col gap-3 p-4">
            <p className="text-sm text-muted-foreground">
              {!isNetwork ? (
                t("app.backendUnavailable")
              ) : readiness === "noChanges" ? (
                t("share.publish.noChanges")
              ) : readiness === "nothingSelected" ? (
                t("share.publish.pickWhatToUpdate")
              ) : summary.length === 0 ? (
                t("share.publish.onlyPack")
              ) : (
                <>
                  {t("share.publish.willSend")}{" "}
                  <span className="text-foreground">
                    {summary.map(partLabel).join(" · ")}
                  </span>
                </>
              )}
            </p>

            {shareUrl && (
              <div className="flex h-9 items-center gap-2 rounded-lg bg-surface-3 px-3">
                <Link2 className="size-4 shrink-0 text-faint" />
                <Hint
                  content={redact.value(shareUrl)}
                  variant="text"
                  truncatedOnly
                >
                  <span className="min-w-0 flex-1 truncate text-xs text-muted-foreground">
                    {redact.value(shareUrl)}
                  </span>
                </Hint>
                <Hint content={t("common.copy")}>
                  <Button
                    size="icon-xs"
                    variant="ghost"
                    aria-label={t("common.copy")}
                    onClick={async () => {
                      await copyWithFeedback(shareUrl);
                    }}
                  >
                    <Copy />
                  </Button>
                </Hint>
              </div>
            )}

            <Collapse show={isPublishing || !!publishProgress}>
              {isPublishing || publishProgress ? (
                <div ref={progressRef} className="grid gap-1.5">
                  <div className="flex items-center justify-between gap-3 text-xs">
                    <span
                      className={
                        publishProgress?.stage === "error"
                          ? "text-destructive"
                          : "text-muted-foreground"
                      }
                    >
                      {publishProgress
                        ? stageText(publishProgress.stage)
                        : t("share.publishProgress.starting")}
                    </span>
                    {publishProgress?.stage === "uploadingOther" &&
                    typeof publishProgress.loaded === "number" &&
                    typeof publishProgress.total === "number" ? (
                      <span className="shrink-0 text-faint tabular-nums">
                        {formatBytes(publishProgress.loaded, sizeLabels)}
                        {" / "}
                        {formatBytes(publishProgress.total, sizeLabels)}
                      </span>
                    ) : (
                      <span className="shrink-0 text-faint tabular-nums">
                        {publishProgress
                          ? `${Math.min(100, Math.max(0, publishProgress.percent))}%`
                          : "…"}
                      </span>
                    )}
                  </div>
                  <Progress
                    className={cn(
                      !publishProgress && "progress-sweep",
                      publishProgress?.stage === "error" &&
                        "bg-destructive/20 [&>[data-slot=progress-indicator]]:bg-destructive",
                    )}
                    value={
                      publishProgress
                        ? Math.min(100, Math.max(0, publishProgress.percent))
                        : 100
                    }
                  />
                  {publishProgress?.stage === "error" && (
                    <p className="whitespace-pre-line text-xs text-destructive">
                      {publishProgress.errorDetail ||
                        publishErrorText(
                          publishProgress.errorCode || "generic",
                        )}
                      {publishProgress.failedStage
                        ? ` (${stageText(publishProgress.failedStage)})`
                        : ""}
                    </p>
                  )}
                </div>
              ) : null}
            </Collapse>

            <Button
              variant="secondary"
              className="w-full"
              disabled={isPublishDisabled}
              onClick={() => void handlePublish()}
            >
              {isLoading && loadingType === "share" ? (
                <Loader2 className="animate-spin" />
              ) : (
                <ArrowUpFromLine />
              )}
              {shareType === "new"
                ? t("share.publish.action")
                : t("versions.publish")}
            </Button>

            {shareType === "update" && (
              <Button
                variant="ghost"
                className="w-full text-destructive hover:text-destructive"
                disabled={isLoading}
                onClick={() => setIsConfirmingDelete(true)}
              >
                <Trash />
                {t("ownModpacks.deleteAction")}
              </Button>
            )}
          </Panel>
        </div>
      </div>

      {isConfirmingDelete && (
        <Confirmation
          title={t("ownModpacks.deleteQuestion", {
            name: selectedVersion?.version.name,
          })}
          content={[{ text: t("ownModpacks.deleteLoss") }]}
          buttons={[
            {
              text: t("common.cancel"),
              color: "secondary",
              onClick: () => setIsConfirmingDelete(false),
            },
            {
              text: t("ownModpacks.deleteAction"),
              color: "danger",
              loading: isLoading && loadingType === "delete",
              onClick: async () => {
                await handleDelete();
                setIsConfirmingDelete(false);
              },
            },
          ]}
          onClose={() => setIsConfirmingDelete(false)}
        />
      )}
    </div>
  );
}
