import {
  Suspense,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useAtom, useAtomValue, useSetAtom } from "jotai";
import { translationPanelRequestAtom } from "@renderer/features/instances/translationActivity";
import { useTranslation } from "react-i18next";
import {
  CircleCheck,
  Ellipsis,
  ImagePlus,
  Link,
  Loader2,
  Pencil,
  Play,
  RotateCcw,
  Save,
  Share2,
  Upload,
} from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Collapse } from "@/components/ui/collapse";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { resolveInstanceSettings } from "@/shared/instanceSettings";
import { parseArgs } from "@renderer/utilities/jvmArguments";
import { revokePreviousBlobUrl } from "@renderer/utilities/file";
import { Hint } from "@renderer/components/Hint";
import { ArgumentsSkeleton } from "@renderer/components/ArgumentsSkeleton";
import { Confirmation } from "@renderer/components/Modals/Confirmation";
import { BlockedMods } from "@renderer/components/Modals/BlockedMods";
import { CreateServer } from "@renderer/features/servers/CreateServer";
import { ServerCreateEmpty } from "@renderer/features/servers/ServerCreateEmpty";
import { ServerControlSkeleton } from "@renderer/features/servers/ServerControlSkeleton";
import { ServersSkeleton } from "@renderer/features/servers/ServersSkeleton";
import { ShareSkeleton } from "@renderer/features/share/ShareSkeleton";
import { BisectSkeleton } from "@renderer/features/bisect/BisectSkeleton";
import { LogsSkeleton } from "@renderer/features/logs/LogsSkeleton";
import { WorldsSkeleton } from "@renderer/features/worlds/WorldsSkeleton";
import { ContentManagerSkeleton } from "@renderer/features/mods/ContentManagerSkeleton";
import { isRunningAtom, pathsAtom, versionsAtom } from "@renderer/stores/atoms";
import { launchProgressAtom } from "@renderer/features/launch/launchProgress";
import { LaunchGlow } from "@renderer/features/launch/LaunchGlow";
import { hasShaderLoader } from "@/shared/shaderLoaders";
import { navigate } from "@renderer/navigation/navigate";
import { getBlockingIds } from "@renderer/navigation/guards";
import { currentRouteAtom } from "@renderer/navigation/store";
import type { InstanceTab } from "@renderer/navigation/routes";
import type { RunGameParams } from "@renderer/features/launch/types";
import { ConfigsPanel } from "@renderer/features/configs/ConfigsPanel";
import { useInstanceFacts } from "@renderer/features/instances/useInstanceFacts";
import { duplicateInstance } from "@renderer/features/instances/duplicateInstance";
import { openPortDialog } from "@renderer/features/port/portStore";
import { InstanceOverviewTab } from "@renderer/features/instances/InstanceOverviewTab";
import {
  buildInstanceActions,
  OVERVIEW_TILE_IDS,
  pickActions,
  type InstanceAction,
} from "@renderer/features/instances/instanceActions";
import { TagsDialog } from "@renderer/features/instances/TagsDialog";
import { instanceKey } from "@renderer/features/instances/selectors";
import { InstanceSettingsPanel } from "@renderer/features/instances/InstanceSettingsPanel";
import { SharedSettingsCard } from "@renderer/features/sharedSettings/SharedSettingsCard";
import { PackChannelCard } from "@renderer/features/packAuthor/PackChannelCard";
import { usePackChannel } from "@renderer/features/packAuthor/usePackAuthor";
import { hasChannelContent } from "@renderer/features/packAuthor/packChannel";
import {
  ModTranslationRow,
  canTranslateMods,
} from "@renderer/features/instances/ModTranslationRow";
import { CompanionModRow } from "@renderer/features/companion/CompanionModRow";
import { instanceRequiredJava } from "@renderer/features/java/javaChoices";
import { InstanceStatisticsPanel } from "@renderer/features/instances/InstanceStatisticsPanel";
import {
  InstanceHeader,
  RENAME_INPUT_ID,
} from "@renderer/features/instances/InstanceHeader";
import { InstanceAttention } from "@renderer/features/instances/InstanceAttention";
import { attentionKinds } from "@renderer/features/instances/attentionKinds";
import { useModUpdateCount } from "@renderer/features/instances/useModUpdateCount";
import { InstanceTabBar } from "@renderer/features/instances/InstanceTabBar";
import { InstanceUpdateDetails } from "@renderer/features/instances/InstanceUpdateDetails";
import {
  countContent,
  instanceLastLaunch,
} from "@renderer/features/instances/contentCounts";
import { clearLauncherTemp } from "@renderer/features/instances/launcherTemp";
import {
  buildInstanceTabs,
  resolveActiveTab,
} from "@renderer/features/instances/instanceTabs";
import { hasUpdateDetails } from "@renderer/features/instances/updateSummary";
import { useInstanceContents } from "@renderer/features/instances/useInstanceInsights";
import { useInstanceEditor } from "@renderer/features/instances/useInstanceEditor";
import { useInstanceUpdateDetails } from "@renderer/features/instances/useInstanceUpdateDetails";
import { InstanceLoaderCard } from "@renderer/features/instances/InstanceLoaderCard";
import { LoaderVersionPanel } from "@renderer/features/instances/LoaderVersionPanel";
import { findLoaderUpdate } from "@renderer/features/instances/loaderUpdate";
import { useInstanceDataRevision } from "@renderer/features/instances/instanceRevision";
import {
  useLoaderCatalog,
  useLoaderRequirements,
} from "@renderer/features/instances/useLoaderVersions";
import {
  InstanceJarCard,
  JarModsRow,
} from "@renderer/features/instances/InstanceJarCard";
import { JarModsPanel } from "@renderer/features/instances/JarModsPanel";
import { OptiFinePanel } from "@renderer/features/optifine/OptiFinePanel";
import { ModTranslationPanel } from "@renderer/features/instances/ModTranslationPanel";
import { countFeature } from "@renderer/features/usage/usage";
import { OptiFineSettingsRow } from "@renderer/features/optifine/OptiFineSettingsRow";
import { showsJarModsCard } from "@renderer/features/instances/jarMods";
import { isModdedLoader } from "@/shared/loaderCompat";
import { useSyncGuard } from "@renderer/features/instances/useSyncGuard";
import {
  SAVED_FLASH_MS,
  useRecentFlag,
} from "@renderer/utilities/useRecentFlag";
import { bumpInstanceDataRevision } from "@renderer/features/instances/instanceRevision";
import { ModpackPanel } from "@renderer/features/modpack/ModpackPanel";
import {
  canUpdateFromArchive,
  useModpackSource,
} from "@renderer/features/modpack/useModpackSource";
import {
  LazyArguments,
  LazyDeleteVersion,
  LazyExport,
  LazyImageCropper,
  LazyBisect,
  LazyLogs,
  LazyModManager,
  LazyServerControl,
  LazyServersPanel,
  LazyShare,
  LazyWorlds,
  useInstancePanelPreload,
} from "./lazyPanels";
import {
  resolveDefaultTab,
  visibleTabs,
} from "@renderer/features/layout/layout";
import { useLayout } from "@renderer/features/layout/useLayout";
import { useBisectSession } from "@renderer/features/bisect/bisectStore";
import { parseVersionOwner } from "@renderer/utilities/versionPure";
import { copyWithFeedback } from "@renderer/utilities/copyFeedback";
import { buildPackShareUrl } from "@renderer/utilities/packShare";
import { usePackShortCode } from "@renderer/utilities/packShortCode";
import { getLoaderInfo } from "@renderer/components/Loaders";
import { SubViewHeader } from "@renderer/features/settings/SettingsPrimitives";

const api = window.api;

export function InstanceScreen({
  runGame,
}: {
  runGame: (params: RunGameParams) => Promise<void>;
}) {
  const { t } = useTranslation();

  const currentRoute = useAtomValue(currentRouteAtom);
  const paths = useAtomValue(pathsAtom);
  const isLaunching = useAtomValue(isRunningAtom);
  const launchProgress = useAtomValue(launchProgressAtom);

  const [isOpenExportModal, setIsOpenExportModal] = useState(false);
  const [isCropping, setIsCropping] = useState(false);
  const [croppedImage, setCroppedImage] = useState("");
  const [isOpenDel, setIsOpenDel] = useState(false);
  const [isResetOpen, setIsResetOpen] = useState(false);
  const [isLoaderPanelOpen, setIsLoaderPanelOpen] = useState(false);
  const [isJarPanelOpen, setIsJarPanelOpen] = useState(false);
  const [isOptiFinePanelOpen, setIsOptiFinePanelOpen] = useState(false);
  const [isTranslationPanelOpen, setIsTranslationPanelOpen] = useState(false);
  const [isTagsOpen, setIsTagsOpen] = useState(false);
  const [isLogoPickerOpen, setIsLogoPickerOpen] = useState(false);
  const menuFollowUp = useRef<"rename" | "logo" | null>(null);
  const [translationPanelRequest, setTranslationPanelRequest] = useAtom(
    translationPanelRequestAtom,
  );

  const routeTab =
    currentRoute.name === "instance" ? currentRoute.tab : undefined;

  const setActiveTab = (tab: InstanceTab) => {
    if (currentRoute.name !== "instance") return;
    if (tab !== "settings") {
      setIsLoaderPanelOpen(false);
      setIsJarPanelOpen(false);
      setIsOptiFinePanelOpen(false);
      setIsTranslationPanelOpen(false);
    }

    navigate({
      name: "instance",
      id: currentRoute.id,
      tab: tab === defaultTab ? undefined : tab,
    });
  };

  const closeScreen = async () => {
    navigate({ name: "home" }, { force: true });
    await clearLauncherTemp(paths.launcher);
  };

  const editor = useInstanceEditor({
    closeModal: () => void closeScreen(),
    runGame,
  });
  const isSavedShown = useRecentFlag(editor.savedAt, SAVED_FLASH_MS);

  const {
    version,
    account,
    settings,
    server,
    setServer,
    draft,
    content,
    changes,
    share,
    flags,
    isNetwork,
    isInternetOnline,
    isInstallActive,
    isOwnerVersion,
    isForeignInstance,
    isVersionRunning,
    isLoading,
    loadingType,
    nameCheck,
    canSave,
  } = editor;

  useInstancePanelPreload();

  const launchingHere =
    isLaunching && launchProgress?.versionName === version?.version.name;
  const contents = useInstanceContents(version?.versionPath);
  const modpackState = useModpackSource(version, isInternetOnline);

  useEffect(() => {
    if (!version || translationPanelRequest !== version.versionPath) return;
    setTranslationPanelRequest(null);
    setIsLoaderPanelOpen(false);
    setIsJarPanelOpen(false);
    setIsOptiFinePanelOpen(false);
    setIsTranslationPanelOpen(true);
  }, [version, translationPanelRequest, setTranslationPanelRequest]);
  const bisectSession = useBisectSession(version?.versionPath);
  const setVersions = useSetAtom(versionsAtom);
  const updateDetails = useInstanceUpdateDetails(version);
  const syncGuard = useSyncGuard({
    versionPath: version?.versionPath,
    isDownloaded: version?.version.downloadedVersion,
    summary: updateDetails.summary,
    onSync: () => void share.sync(),
  });

  const dataRevision = useInstanceDataRevision();
  const loaderName = version?.version.loader.name;
  const isModded = isModdedLoader(loaderName);
  const loaderCatalog = useLoaderCatalog(
    isModded ? loaderName : undefined,
    version?.version.version.id,
  );
  const loaderRequirements = useLoaderRequirements(
    version?.versionPath,
    loaderName,
    isLoaderPanelOpen && routeTab === "settings",
    dataRevision,
  );
  const loaderUpdate = findLoaderUpdate(
    loaderCatalog.versions ?? [],
    version?.version.loader.version?.id,
    loaderName,
  );
  const modTitles = useMemo(() => {
    const titles = new Map<string, string>();
    for (const mod of content.mods) {
      for (const file of mod.version?.files ?? []) {
        if (file.filename) titles.set(file.filename, mod.title);
      }
    }
    return titles;
  }, [content.mods]);

  const openLoaderPanel = () => {
    setIsJarPanelOpen(false);
    setIsOptiFinePanelOpen(false);
    setIsTranslationPanelOpen(false);
    setIsLoaderPanelOpen(true);
    setActiveTab("settings");
  };

  const packCode = version?.version.shareCode || undefined;
  const isPackAuthor =
    !!packCode &&
    !version?.version.downloadedVersion &&
    isOwnerVersion &&
    !!account &&
    account.type !== "plain";
  const isPackSubscriber = !!packCode && !!version?.version.downloadedVersion;
  const packChannel = usePackChannel(
    packCode,
    isPackAuthor || isPackSubscriber,
  );
  const isChannelShown = isPackAuthor
    ? !!packChannel.data
    : hasChannelContent(packChannel.data);

  const tabs = useMemo(
    () =>
      buildInstanceTabs({
        contentCount: countContent(content.mods),
        worldCount: contents.worlds,
        serverCount: editor.servers.length,
        hasConfigs: contents.hasConfigs,
        isModded,
        hasStatistics: contents.hasStatistics || isPackAuthor,
        hasServerManager: !!version?.version.version?.serverManager,
        hasOwnServer: !!server,
        canCreateServer: flags.showServerManagerAction,
        hasUnsavedSettings: changes.changeKinds.includes("settings"),
        hasUnsavedArguments: changes.changeKinds.includes("arguments"),
        hasModpack:
          !!version?.version.modpack ||
          (!!version && canUpdateFromArchive(version.version, modpackState.hasBase)),
        hasModpackUpdate: !!modpackState.update,
        hasBisect: !!bisectSession || routeTab === "bisect",
        isBisectActive: !!bisectSession,
      }),
    [
      bisectSession,
      routeTab,
      modpackState.update,
      modpackState.hasBase,
      contents,
      content.mods.length,
      editor.servers.length,
      server,
      version,
      changes.changeKinds,
      isPackAuthor,
      flags.showServerManagerAction,
      isModded,
    ],
  );

  const layout = useLayout();
  const defaultTab = resolveDefaultTab(
    tabs.map((tab) => tab.id),
    layout,
  );
  const activeTab = resolveActiveTab(tabs, routeTab ?? defaultTab);
  const shownTabs = visibleTabs(tabs, layout, activeTab);
  const compactHeader = share.isShareModal || activeTab !== "overview";

  const saveBlockedReason = !changes.hasChanges
    ? t("versions.saveBlocked.noChanges")
    : isForeignInstance
      ? t("versions.saveBlocked.notOwner")
      : undefined;

  const publicationOwner =
    version?.version.shareCode &&
    !version.version.downloadedVersion &&
    !isOwnerVersion
      ? parseVersionOwner(version.version.owner)
      : null;

  const shareBlockedReason = changes.hasChanges
    ? t("versions.shareBlocked.unsaved")
    : publicationOwner
      ? t("versions.shareBlocked.otherAccount", {
          nickname: publicationOwner.nickname,
        })
      : !isNetwork
        ? t("app.backendUnavailable")
        : account?.type === "plain"
          ? t("versions.shareBlocked.plainAccount")
          : undefined;

  const serverBlockedReason = server
    ? isLoading
      ? t("versions.installBusy")
      : undefined
    : editor.isServerCreate
      ? t("versions.serverBlocked.installing")
      : isLoading || isInstallActive
        ? t("versions.installBusy")
        : !flags.canFetchServerCore
          ? t("versions.serverBlocked.offline")
          : undefined;

  const playBlockedReason = !account
    ? t("versions.playBlocked.noAccount")
    : isInstallActive
      ? t("versions.installBusy")
      : content.isApplying
        ? t("versions.playBlocked.applying")
        : undefined;

  const unsavedKinds = changes.changeKinds
    .map((kind) => t(`versions.unsaved.kind.${kind}`))
    .join(" · ");

  const readOnlyHint = t("versions.readOnlyHint");

  const packShortCode = usePackShortCode(
    version?.version.shareCode || undefined,
    version?.version.shortCode,
  );
  const sharedLink =
    version?.version.downloadedVersion && version.version.shareCode
      ? packShortCode || version.version.shareCode
      : undefined;

  const actionGroups = version
    ? buildInstanceActions({
        instance: version,
        t,
        canPlay:
          !!account && !isInstallActive && !isLaunching && !content.isApplying,
        isRunningInstance: isVersionRunning,
        onPlay: editor.requestPlay,
        onPlayAnother: editor.requestPlay,
        onManageTags: () => setIsTagsOpen(true),
        onDuplicate: () => void duplicateInstance(version),
        onPort: () => openPortDialog(version),
        onDelete: () => setIsOpenDel(true),
        account,
        isBusy: isInstallActive,
        screen: {
          isLoading,
          loadingType,
          isOnline: isInternetOnline,
          hasAccount: !!account,
          devMode: !!settings?.devMode,
          onCheckIntegrity: () => void editor.runIntegrityCheck(),
          onExport: () => setIsOpenExportModal(true),
          onCopyRunCommand: (relative) => void editor.copyRunCommand(relative),
          onCreateShortcut: () => void editor.createShortcut(),
        },
      })
    : [];

  const canRename = flags.canRenameVersion && !isVersionRunning;

  const startRename = () => {
    countFeature("manage.rename");
    draft.setEditName(true);
  };

  const identityActions: InstanceAction[] = [
    {
      id: "rename",
      label: t("common.rename"),
      icon: Pencil,
      disabled: !canRename || isLoading,
      onSelect: () => {
        menuFollowUp.current = "rename";
        startRename();
      },
    },
  ];
  if (flags.canEditLogo) {
    identityActions.push({
      id: "logo",
      label: t("versions.changeLogo"),
      icon: ImagePlus,
      disabled: isLoading,
      onSelect: () => {
        menuFollowUp.current = "logo";
      },
    });
  }

  const menuGroups: InstanceAction[][] = [
    identityActions,
    ...actionGroups
      .map((group) =>
        group.filter(
          (action) => action.id !== "play" && action.id !== "play-another",
        ),
      )
      .filter((group) => group.length > 0),
  ];

  const canShare =
    !changes.hasChanges &&
    !isLoading &&
    !isForeignInstance &&
    isNetwork &&
    account?.type !== "plain";
  const canManageShare =
    !changes.hasChanges && !isLoading && isNetwork && isOwnerVersion;

  const shareButton = (
    label: string,
    icon: ReactNode,
    onClick: () => void,
    disabled: boolean,
    hint?: string,
  ) => (
    <Hint content={hint}>
      <Button
        type="button"
        size={compactHeader ? "default" : "lg"}
        variant="outline"
        disabled={disabled}
        onClick={() => {
          countFeature("manage.share");
          onClick();
        }}
      >
        {icon}
        {label}
      </Button>
    </Hint>
  );

  const shareAction = !version
    ? null
    : flags.showPublishActions
      ? shareButton(
          t("versions.publish"),
          isLoading && loadingType === "check_diff" ? (
            <Loader2 className="animate-spin" />
          ) : (
            <Upload />
          ),
          share.openShareManagement,
          !canManageShare,
          canManageShare ? undefined : shareBlockedReason,
        )
      : flags.showShareManagementAction
        ? shareButton(
            t("versions.share"),
            <Share2 />,
            share.openShareManagement,
            !canManageShare,
            canManageShare ? undefined : shareBlockedReason,
          )
        : flags.showShareAction
          ? shareButton(
              t("versions.share"),
              <Share2 />,
              () => {
                share.setShareType("new");
                share.setShareModal(true);
              },
              !canShare,
              canShare ? undefined : shareBlockedReason,
            )
          : sharedLink
            ? shareButton(
                t("versions.share"),
                <Link />,
                () => void copyWithFeedback(buildPackShareUrl(sharedLink)),
                false,
                t("versions.copyShareLink"),
              )
            : null;

  const headerActions = (
    <>
      {shareAction}

      <DropdownMenu>
        <Hint content={t("common.more")}>
          <DropdownMenuTrigger asChild>
            <Button
              type="button"
              size={compactHeader ? "icon" : "icon-lg"}
              variant="outline"
              aria-label={t("common.more")}
            >
              <Ellipsis />
            </Button>
          </DropdownMenuTrigger>
        </Hint>
        <DropdownMenuContent
          align="end"
          className="min-w-60"
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            const followUp = menuFollowUp.current;
            menuFollowUp.current = null;
            if (followUp === "rename") {
              document.getElementById(RENAME_INPUT_ID)?.focus();
            } else if (followUp === "logo") {
              countFeature("manage.logoPicker");
              setIsLogoPickerOpen(true);
            }
          }}
        >
          {menuGroups.map((group, index) => (
            <div key={group[0]?.id ?? index}>
              {index > 0 && <DropdownMenuSeparator />}
              {group.map((action) => (
                <DropdownMenuItem
                  key={action.id}
                  variant={action.destructive ? "destructive" : "default"}
                  disabled={action.disabled}
                  onSelect={action.onSelect}
                >
                  <action.icon />
                  <span>{action.label}</span>
                </DropdownMenuItem>
              ))}
            </div>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>

      <LaunchGlow active={launchingHere}>
        <Hint
          content={
            playBlockedReason ??
            (isVersionRunning && !isLaunching
              ? t("versions.playAnotherInstance")
              : undefined)
          }
        >
          <Button
            type="button"
            size={compactHeader ? "default" : "lg"}
            className={compactHeader ? "min-w-28" : "min-w-32"}
            disabled={
              !account || isInstallActive || isLaunching || content.isApplying
            }
            onClick={editor.requestPlay}
          >
            {isLaunching || content.isApplying ? (
              <Loader2 className="animate-spin" />
            ) : (
              <Play />
            )}
            {isVersionRunning && !isLaunching
              ? t("versions.playAnotherShort")
              : t("nav.play")}
          </Button>
        </Hint>
      </LaunchGlow>
    </>
  );

  const modUpdates = useModUpdateCount(
    version,
    content.mods,
    isInternetOnline && activeTab === "overview" && !isForeignInstance,
  );

  const attention = version
    ? attentionKinds({
        hasManifest: version.hasManifest,
        versionDiffence: share.versionDiffence,
        isDownloaded: !!version.version.downloadedVersion,
        hasModpackUpdate: !!modpackState.update,
        hasLoaderUpdate: isModded && !!loaderUpdate,
        modUpdates,
      })
    : [];

  const attentionPanel =
    version && attention.length > 0 ? (
      <InstanceAttention
        kinds={attention}
        handlers={{
          updateSummary: updateDetails.summary,
          isUpdateDetailsOpen: updateDetails.isOpen,
          onToggleUpdateDetails: updateDetails.toggle,
          isSyncing: isLoading && loadingType === "sync",
          canSync: !changes.hasChanges && !isLoading && isNetwork,
          onSync: () => void syncGuard.requestSync(),
          isRepairing: isLoading && loadingType === "check",
          canRepair: !isLoading && isInternetOnline && !isVersionRunning,
          onRepair: () => void editor.runIntegrityCheck(),
          modpackUpdate: modpackState.update
            ? {
                from: version.version.modpack?.versionNumber ?? "—",
                to:
                  modpackState.update.versionNumber ??
                  modpackState.update.name,
              }
            : undefined,
          onOpenModpack: () => setActiveTab("modpack"),
          loaderUpdate: loaderUpdate
            ? {
                loader: getLoaderInfo(loaderName).name,
                from: version.version.loader.version?.id,
                to: loaderUpdate,
              }
            : undefined,
          onOpenLoader: openLoaderPanel,
          modUpdates,
          onOpenContent: () => setActiveTab("content"),
        }}
      />
    ) : null;

  const channelCard =
    version && packCode && isChannelShown ? (
      <PackChannelCard
        key={packCode}
        code={packCode}
        isAuthor={isPackAuthor}
        playBlockedReason={
          playBlockedReason ??
          (isLaunching ? t("packAuthor.channel.launching") : undefined)
        }
        onPlayServer={(address) =>
          void runGame({ version, quick: { multiplayer: address } })
        }
      />
    ) : null;

  const resolved = resolveInstanceSettings(settings, draft.overrides);
  const facts = useInstanceFacts({
    instance: version,
    onOpenModpack: () => setActiveTab("modpack"),
  });
  const isArgumentsView = routeTab === "arguments" && activeTab === "settings";
  const argumentCount =
    parseArgs(draft.runArguments.jvm).length +
    parseArgs(draft.runArguments.game).length;

  return (
    <>
      <section className="flex h-full min-h-0 flex-col overflow-hidden">
        {version && (
          <InstanceHeader
            instance={version}
            compact={compactHeader}
            rename={{
              value: draft.name,
              editing: draft.editName,
              check: nameCheck,
              busy: isLoading,
              allowed: canRename,
              onChange: draft.setName,
              onStart: startRename,
              onCancel: editor.cancelRename,
              onCommit: () => void editor.renameInstance(),
            }}
            logo={{
              image: draft.image,
              editable: flags.canEditLogo,
              busy: isLoading,
              onPickFile: async () => {
                const filePaths = await api.other.openFileDialog();
                if (!filePaths || filePaths.length === 0) return;
                setCroppedImage(filePaths[0]);
                setIsCropping(true);
              },
              onApply: (blob) => {
                const url = URL.createObjectURL(blob);
                draft.setImage((prev) => revokePreviousBlobUrl(prev, url) ?? "");
                draft.setIsLogoChanged(true);
              },
              onRemove: () => {
                draft.setImage("");
                draft.setIsLogoChanged(true);
              },
              pickerOpen: isLogoPickerOpen,
              onPickerOpenChange: setIsLogoPickerOpen,
            }}
            modsCount={countContent(content.mods)}
            memoryMb={resolved.xmx}
            lastLaunchedAt={instanceLastLaunch(
              version.version.lastLaunch,
              editor.statistics,
            )}
            isRunning={isVersionRunning}
            hasUpdate={share.versionDiffence === "old"}
            isOffline={!isInternetOnline}
            needsAccount={!account}
            isReadOnly={isForeignInstance}
            actions={headerActions}
          />
        )}

        <div className="mt-2 shrink-0">
          <InstanceTabBar
            items={shownTabs}
            active={share.isShareModal ? null : activeTab}
            onSelect={(tab) => {
              share.setShareModal(false);
              setActiveTab(tab);
            }}
          />
        </div>

        <div
          id="instance-tabpanel"
          role="tabpanel"
          aria-labelledby={`instance-tab-${activeTab}`}
          className="min-h-0 flex-1 overflow-hidden pt-4"
        >
          {share.isShareModal ? (
            <Suspense
              fallback={
                <ShareSkeleton
                  shareType={share.shareType}
                  parent={version?.version.name}
                />
              }
            >
              <LazyShare
                closeModal={() => share.setShareModal(false)}
                shareType={share.shareType}
                modpack={share.tempModpack}
                diffenceUpdateData={share.diffenceUpdateData}
                onPublished={() => {
                  share.setVersionDiffence("sync");
                  share.setDiffenceUpdateData("");
                }}
              />
            </Suspense>
          ) : activeTab === "modpack" && version ? (
            <ModpackPanel
              instance={version}
              state={modpackState}
              account={account}
              server={server}
              isOnline={isInternetOnline}
              isRunning={isVersionRunning}
              isBusy={isLoading || isInstallActive || content.isApplying}
              isReadOnly={isForeignInstance}
              hasUnsavedChanges={changes.hasChanges}
              onUpdated={() => {
                draft.reset();
                bumpInstanceDataRevision();
                setVersions((previous) => [...previous]);
                void share.refreshPublishDiff();
              }}
            />
          ) : activeTab === "bisect" && version ? (
            <Suspense
              fallback={
                <BisectSkeleton
                  variant={
                    bisectSession
                      ? "session"
                      : bisectSession === null
                        ? "setup"
                        : undefined
                  }
                />
              }
            >
              <LazyBisect
                version={version}
                mods={content.mods}
                isRunning={isVersionRunning}
                runGame={runGame}
              />
            </Suspense>
          ) : activeTab === "logs" && version ? (
            <Suspense fallback={<LogsSkeleton />}>
              <LazyLogs runGame={runGame} />
            </Suspense>
          ) : activeTab === "server" && version && server ? (
            <Suspense fallback={<ServerControlSkeleton />}>
              <LazyServerControl onDelete={() => setServer(undefined)} />
            </Suspense>
          ) : activeTab === "server" && version ? (
            <ServerCreateEmpty
              blockedReason={serverBlockedReason}
              isInstalling={
                (isLoading && loadingType === "server") ||
                (editor.isServerCreate && isInstallActive)
              }
              onCreate={() =>
                void editor.installServer(() => setActiveTab("server"))
              }
            />
          ) : activeTab === "statistics" && version ? (
            <InstanceStatisticsPanel
              instance={version}
              authorCode={isPackAuthor ? packCode : null}
            />
          ) : activeTab === "configs" && version ? (
            <ConfigsPanel
              versionPath={version.versionPath}
              disabled={isLoading}
              mods={content.mods}
              onRunGame={editor.requestPlay}
              runBlockedReason={
                playBlockedReason ??
                (isLaunching ? t("packAuthor.channel.launching") : undefined)
              }
            />
          ) : isArgumentsView && version ? (
            <div className="flex h-full min-h-0 flex-col">
              <SubViewHeader
                parent={t("shell.tabs.settings")}
                title={t("shell.tabs.arguments")}
                onBack={() => setActiveTab("settings")}
              />
              <div className="min-h-0 flex-1">
                <Suspense fallback={<ArgumentsSkeleton />}>
                  <LazyArguments
                    settings={resolved}
                    runArguments={draft.runArguments}
                    setArguments={draft.setRunArguments}
                  />
                </Suspense>
              </div>
            </div>
          ) : activeTab === "settings" && version && isOptiFinePanelOpen ? (
            <OptiFinePanel
              instance={version}
              lockedReason={
                isForeignInstance
                  ? readOnlyHint
                  : isVersionRunning
                    ? t("instanceSettings.runningHint")
                    : undefined
              }
              onClose={() => setIsOptiFinePanelOpen(false)}
            />
          ) : activeTab === "settings" && version && isTranslationPanelOpen ? (
            <ModTranslationPanel
              versionPath={version.versionPath}
              lockedReason={
                isForeignInstance
                  ? readOnlyHint
                  : isVersionRunning
                    ? t("instanceSettings.runningHint")
                    : undefined
              }
              onClose={() => setIsTranslationPanelOpen(false)}
            />
          ) : activeTab === "settings" && version && isJarPanelOpen ? (
            <JarModsPanel
              instance={version}
              lockedReason={
                isForeignInstance
                  ? readOnlyHint
                  : isVersionRunning
                    ? t("instanceSettings.runningHint")
                    : undefined
              }
              onClose={() => setIsJarPanelOpen(false)}
            />
          ) : activeTab === "settings" &&
            version &&
            isLoaderPanelOpen &&
            isModded ? (
            <LoaderVersionPanel
              instance={version}
              versions={loaderCatalog.versions}
              isCatalogLoading={loaderCatalog.isLoading}
              catalogFailed={loaderCatalog.failed}
              onReloadCatalog={loaderCatalog.reload}
              scan={loaderRequirements.scan}
              isScanning={loaderRequirements.isLoading}
              modTitles={modTitles}
              blockInput={{
                isReadOnly: isForeignInstance,
                hasAccount: !!account,
                isRunning: isVersionRunning,
                isInstallActive,
                isBusy: isLoading,
                isOnline: isInternetOnline,
              }}
              isChanging={isLoading && loadingType === "loader"}
              isPublishedByOwner={
                !!version.version.shareCode &&
                !version.version.downloadedVersion &&
                !isForeignInstance
              }
              hasServer={!!server}
              onChange={(targetId) => void editor.changeLoaderVersion(targetId)}
              onClose={() => setIsLoaderPanelOpen(false)}
            />
          ) : activeTab === "settings" && version ? (
            <InstanceSettingsPanel
              requiredJavaMajor={instanceRequiredJava(version)}
              overrides={draft.overrides}
              disabled={isLoading || isVersionRunning || isForeignInstance}
              hint={
                isForeignInstance
                  ? readOnlyHint
                  : isVersionRunning
                    ? t("instanceSettings.runningHint")
                    : undefined
              }
              onChange={draft.setOverrides}
              minecraftVersion={version.version.version.id}
              shaderLoader={hasShaderLoader({
                mods: content.mods,
                jarMods: version.version.jarMods,
              })}
              loaderCard={
                isModded ? (
                  <InstanceLoaderCard
                    loader={version.version.loader.name}
                    currentId={version.version.loader.version?.id}
                    minecraftVersion={version.version.version.id}
                    update={loaderUpdate}
                    isChecking={loaderCatalog.isLoading}
                    catalogFailed={loaderCatalog.failed}
                    isChanging={isLoading && loadingType === "loader"}
                    onOpen={() => setIsLoaderPanelOpen(true)}
                    footer={
                      <>
                        {showsJarModsCard(version.version) && (
                          <JarModsRow
                            conf={version.version}
                            onOpen={() => setIsJarPanelOpen(true)}
                          />
                        )}
                        <OptiFineSettingsRow
                          conf={version.version}
                          onOpen={() => setIsOptiFinePanelOpen(true)}
                        />
                        <CompanionModRow
                          instance={version}
                          disabled={
                            isLoading || isVersionRunning || isForeignInstance
                          }
                        />
                      </>
                    }
                  />
                ) : showsJarModsCard(version.version) ? (
                  <InstanceJarCard
                    conf={version.version}
                    onOpen={() => setIsJarPanelOpen(true)}
                    footer={
                      <OptiFineSettingsRow
                        conf={version.version}
                        onOpen={() => setIsOptiFinePanelOpen(true)}
                      />
                    }
                  />
                ) : (
                  <OptiFineSettingsRow
                    conf={version.version}
                    variant="card"
                    onOpen={() => setIsOptiFinePanelOpen(true)}
                  />
                )
              }
              languageRow={
                canTranslateMods(
                  settings.lang,
                  version.version.version.id,
                  version.version.loader.name,
                ) ? (
                  <ModTranslationRow
                    versionPath={version.versionPath}
                    mcVersion={version.version.version.id}
                    loader={version.version.loader.name}
                    disabled={
                      isLoading || isVersionRunning || isForeignInstance
                    }
                    onOpen={() => {
                      countFeature("mods.translationDetails");
                      setIsTranslationPanelOpen(true);
                    }}
                  />
                ) : undefined
              }
              sharedCard={
                <SharedSettingsCard
                  instance={version}
                  disabled={isLoading || isVersionRunning || isForeignInstance}
                />
              }
              facts={facts}
              argumentCount={argumentCount}
              onOpenArguments={() => setActiveTab("arguments")}
            />
          ) : activeTab === "servers" && version ? (
            editor.isServersReady ? (
              <Suspense fallback={<ServersSkeleton />}>
                <LazyServersPanel
                  quickConnectIp={editor.quickConnectIp}
                  setQuickConnectIp={(ip) => void editor.setQuickConnectIp(ip)}
                  onPlayed={() => setActiveTab("overview")}
                  servers={editor.servers}
                  setServers={editor.setServers}
                  runGame={runGame}
                />
              </Suspense>
            ) : (
              <ServersSkeleton />
            )
          ) : activeTab === "worlds" && version ? (
            <Suspense fallback={<WorldsSkeleton />}>
              <LazyWorlds
                onClose={(isFull) => {
                  if (isFull && !changes.hasChanges) void closeScreen();
                  else setActiveTab("overview");
                }}
                runGame={runGame}
                mods={content.mods}
              />
            </Suspense>
          ) : activeTab === "content" && version ? (
            <Suspense
              fallback={
                <ContentManagerSkeleton
                  canManage={!version.version.downloadedVersion}
                />
              }
            >
              <LazyModManager
                mods={content.mods}
                commitMods={content.commitMods}
                awaitedKeys={content.awaitedKeys}
                onClose={() => setActiveTab("overview")}
                loader={version.version.loader.name}
                version={version.version.version}
                isModpacks={false}
                setLoader={() => {}}
                setModpack={() => {}}
                setVersion={() => {}}
                running={isVersionRunning}
                versionPath={version.versionPath}
                onOpenWorlds={() => setActiveTab("worlds")}
              />
            </Suspense>
          ) : version ? (
            <InstanceOverviewTab
              instance={version}
              runGame={runGame}
              hasStatistics={tabs.some((tab) => tab.id === "statistics")}
              actions={pickActions(actionGroups, OVERVIEW_TILE_IDS)}
              facts={{
                memoryMb: resolved.xmx,
                argumentCount,
                loaderUpdate: isModded ? loaderUpdate : undefined,
                onOpenLoader: openLoaderPanel,
              }}
              attention={attentionPanel}
              channel={channelCard}
              updateDetails={
                updateDetails.isOpen &&
                updateDetails.summary &&
                hasUpdateDetails(updateDetails.summary) ? (
                  <InstanceUpdateDetails
                    summary={updateDetails.summary}
                    isDownloaded={version.version.downloadedVersion}
                    onClose={updateDetails.close}
                  />
                ) : null
              }
              onOpenTab={setActiveTab}
              onUseScreenshotAsCover={(file) => {
                setCroppedImage(file);
                setIsCropping(true);
              }}
            />
          ) : null}
        </div>

        <Collapse show={changes.hasChanges || isSavedShown}>
          {!changes.hasChanges && isSavedShown ? (
            <footer
              role="status"
              className="mt-3 flex h-14 items-center gap-2 border-t border-border pt-3 text-xs"
            >
              <CircleCheck className="size-4 shrink-0 text-success" />
              <span className="font-medium">{t("versions.savedInline")}</span>
            </footer>
          ) : changes.hasChanges ? (
            <footer className="mt-3 flex h-14 items-center gap-3 border-t border-border pt-3">
              <span className="flex min-w-0 flex-1 items-center gap-2 text-xs">
                <span className="size-1.5 shrink-0 rounded-full bg-warning" />
                <span className="shrink-0 font-medium">
                  {t("versions.unsaved.title")}
                </span>
                <Hint content={unsavedKinds} variant="text" truncatedOnly>
                  <span className="min-w-0 truncate text-muted-foreground">
                    {unsavedKinds}
                  </span>
                </Hint>
                {!canSave && saveBlockedReason && (
                  <span className="shrink-0 text-warning">
                    {saveBlockedReason}
                  </span>
                )}
              </span>

              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={isLoading}
                onClick={() => setIsResetOpen(true)}
              >
                <RotateCcw />
                {t("common.reset")}
              </Button>

              <Button
                type="button"
                variant="secondary"
                disabled={!canSave}
                onClick={() => void editor.commitSave()}
              >
                {isLoading && loadingType === "save" ? (
                  <Loader2 className="animate-spin" />
                ) : (
                  <Save />
                )}
                {t("common.save")}
              </Button>
            </footer>
          ) : null}
        </Collapse>
      </section>

      {editor.isServerCreate && (
        <CreateServer
          close={editor.closeServerCreate}
          serverCores={editor.serverCores}
        />
      )}

      {isOpenExportModal && version && (
        <Suspense fallback={null}>
          <LazyExport
            onClose={() => setIsOpenExportModal(false)}
            versionPath={version.versionPath}
          />
        </Suspense>
      )}

      {isCropping && version && (
        <Suspense fallback={null}>
          <LazyImageCropper
            onClose={() => {
              setIsCropping(false);
              setCroppedImage("");
            }}
            title={t("common.editingLogo")}
            image={croppedImage}
            size={{ width: 256, height: 256 }}
            instanceFolder={version.versionPath}
            preview={{
              kind: "instance",
              name: version.version.name,
              loader: version.version.loader.name,
              version: version.version.version.id,
            }}
            changeImage={async (url: string) => {
              draft.setImage((prev) => revokePreviousBlobUrl(prev, url) ?? "");
              draft.setIsLogoChanged(true);
            }}
          />
        </Suspense>
      )}

      {syncGuard.confirmation}

      {share.isOpenShareModal && (
        <Confirmation
          title={t("versions.publicUpdateAsk")}
          content={[{ text: t("versions.publicUpdate") }]}
          onClose={() => share.setIsOpenModalShare(false)}
          buttons={[
            {
              text: t("common.update"),
              color: "primary",
              onClick: editor.confirmPublicUpdate,
              loading: isLoading && loadingType === "check_diff",
            },
            {
              text: t("common.cancel"),
              color: "secondary",
              onClick: async () => share.setIsOpenModalShare(false),
            },
          ]}
        />
      )}

      {isOpenDel && (
        <Suspense fallback={null}>
          <LazyDeleteVersion
            close={(isDeleted?: boolean) => {
              setIsOpenDel(false);
              if (isDeleted) {
                editor.forgetInstance();
                void closeScreen();
              }
            }}
          />
        </Suspense>
      )}

      {isResetOpen && changes.hasChanges && (
        <Confirmation
          title={t("versions.resetConfirm.title")}
          onClose={() => setIsResetOpen(false)}
          reversible={false}
          content={[
            {
              text: t("versions.resetConfirm.body", {
                kinds: changes.changeKinds
                  .map((kind) => t(`versions.unsaved.kind.${kind}`))
                  .join(", "),
              }),
              color: "warning",
            },
          ]}
          buttons={[
            {
              text: t("common.cancel"),
              color: "secondary",
              onClick: () => setIsResetOpen(false),
            },
            {
              text: t("common.reset"),
              color: "danger",
              onClick: () => {
                editor.resetDraft();
                setIsResetOpen(false);
              },
            },
          ]}
        />
      )}

      {editor.isPlayAskOpen && changes.hasChanges && (
        <Confirmation
          title={t("versions.playAsk.title")}
          onClose={editor.closePlayAsk}
          content={[
            {
              text: t("versions.playAsk.body", { kinds: unsavedKinds }),
            },
          ]}
          buttons={[
            {
              text: t("common.cancel"),
              color: "secondary",
              onClick: editor.closePlayAsk,
            },
            {
              text: t("versions.playAsk.saveAndPlay"),
              color: "primary",
              loading: isLoading && loadingType === "save",
              onClick: editor.saveAndPlay,
            },
          ]}
        />
      )}

      {isTagsOpen && version && (
        <TagsDialog
          instanceKey={instanceKey(version)}
          name={version.version.name}
          onClose={() => setIsTagsOpen(false)}
        />
      )}

      {editor.isBlockedMods && editor.blockedMods.length > 0 && (
        <BlockedMods
          mods={editor.blockedMods}
          onClose={editor.resolveBlockedMods}
        />
      )}

      {editor.isNotSavedOpen && (
        <Confirmation
          content={[
            {
              text: getBlockingIds().includes("instance-configs")
                ? t("configs.unsavedHint")
                : t("versions.notSavedHint"),
              color: "warning",
            },
          ]}
          onClose={() => editor.closeNotSaved()}
          title={
            getBlockingIds().includes("instance-configs")
              ? t("versions.configNotSavedAsk")
              : t("versions.notSavedAsk")
          }
          reversible={false}
          buttons={[
            {
              text: t("versions.willReturn"),
              color: "secondary",
              onClick: async () => editor.keepEditing(),
            },
            {
              color: "danger",
              text: t("versions.discardChanges"),
              onClick: async () => editor.discardChanges(),
            },
          ]}
        />
      )}
    </>
  );
}
