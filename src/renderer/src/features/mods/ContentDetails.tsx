import { PointerEvent, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useVirtualizer } from "@tanstack/react-virtual";
import {
  AlignLeft,
  ArrowRightLeft,
  ChevronDown,
  ChevronLeft,
  CircleAlert,
  CircleArrowUp,
  Ellipsis,
  GitCompareArrows,
  Languages,
  Loader2,
  Package,
  PackageCheck,
  Plus,
  Trash2,
  X,
} from "@/components/icons";
import {
  ILocalProject,
  IProject,
  IProjectAuthor,
  IVersion as ModVersion,
  Provider,
  VersionReleaseType,
} from "@/types/ModManager";
import { Button } from "@/components/ui/button";
import { Collapse } from "@/components/ui/collapse";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Progress } from "@/components/ui/progress";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { Hint } from "@renderer/components/Hint";
import {
  KeyValue,
  type KeyValueItem,
} from "@renderer/components/layout/KeyValue";
import { formatBytes } from "@renderer/utilities/file";
import { formatCompactNumber } from "@renderer/utilities/numbers";
import { ModDependencies } from "./ModDependencies";
import { dependencyRows } from "./dependencyRows";
import type { ModRelations } from "./modRelations";
import { ContentEntry } from "./entries";
import type { ContentOrigin } from "./filters";
import { formatDate } from "./format";
import { ProjectBody } from "./ProjectBody";
import { ProjectGallery } from "./ProjectGallery";
import { ProjectIcon } from "./ProjectIcon";
import { TranslateToggle } from "./TranslateToggle";
import { useTranslatableText, useVersionChangelog } from "./changelog";
import {
  displayTitle,
  installedVersionLabel,
  versionChange,
} from "./titles";
import {
  ContentMenuItems,
  type ContentAction,
  type ContentActionSections,
} from "./contentActions";

const VERSION_ROW_HEIGHT = 52;
const TAB_CLASS =
  "min-w-0 gap-1 group-data-[variant=line]/tabs-list:flex-initial group-data-[variant=line]/tabs-list:px-2";
const VERSION_SKELETON_WIDTHS = [
  "w-2/3",
  "w-1/2",
  "w-3/5",
  "w-2/5",
  "w-1/2",
  "w-2/3",
  "w-3/5",
  "w-1/2",
];

function TextLinesSkeleton({ widths }: { widths: string[] }) {
  return (
    <div aria-hidden className="flex flex-col">
      {widths.map((width, index) => (
        <div key={index} className="flex h-5 items-center">
          <Skeleton className={cn("h-2.5 rounded", width)} />
        </div>
      ))}
    </div>
  );
}

function VersionRowsSkeleton() {
  return (
    <div aria-hidden className="h-full min-h-0 overflow-hidden px-2 py-2">
      {VERSION_SKELETON_WIDTHS.map((width, index) => (
        <div
          key={index}
          className="px-1"
          style={{ height: `${VERSION_ROW_HEIGHT}px` }}
        >
          <div className="flex h-12 w-full min-w-0 items-center gap-2 rounded-lg px-2">
            <div className="flex min-w-0 flex-1 flex-col">
              <div className="flex h-5 items-center">
                <Skeleton className={cn("h-2.5 rounded", width)} />
              </div>
              <div className="flex h-4 items-center">
                <Skeleton className="h-2 w-24 rounded" />
              </div>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

function releaseTypeClass(type: VersionReleaseType | undefined): string {
  if (type === "beta") return "text-warning";
  if (type === "alpha") return "text-destructive";
  return "text-muted-foreground";
}

export interface DetailProgress {
  label: string;
  percent: number | null;
}

const PROVIDER_LABELS: Partial<Record<Provider, string>> = {
  [Provider.CURSEFORGE]: "CurseForge",
  [Provider.MODRINTH]: "Modrinth",
};

export function ContentDetails({
  entry,
  project,
  versions,
  selectedVersion,
  installedVersionId,
  isLoading,
  isBusy,
  lockedHint,
  error,
  depsError,
  canEdit,
  canGoBack,
  isModpacks,
  lang,
  sizeUnits,
  gameVersion,
  progress,
  canTranslate,
  isTranslating,
  deletionBlockers,
  alsoRemoves,
  origin,
  dependentCount,
  latestVersion,
  isEnabled,
  canToggle,
  fileMissing,
  isInstalling,
  onToggleEnabled,
  onFetch,
  onUpdate,
  moreActions,
  onMenuAction,
  findInstalled,
  onBack,
  onClose,
  onSelectVersion,
  onInstall,
  onDelete,
  onOpenDependency,
  onOpenLink,
  onTranslate,
  onRetry,
  width,
  clampWidth,
  onResizeEnd,
  onResetWidth,
  relations = null,
  relationsScanning = false,
  onLoadRelations,
  onOpenInstalled,
  onAuthor,
}: {
  entry: ContentEntry;
  project: IProject | null;
  versions: ModVersion[];
  selectedVersion: ModVersion | null;
  installedVersionId: string | null;
  isLoading: boolean;
  isBusy: boolean;
  lockedHint?: string;
  error: boolean;
  depsError: boolean;
  canEdit: boolean;
  canGoBack: boolean;
  isModpacks: boolean;
  lang: string;
  sizeUnits: string[];
  gameVersion?: string;
  progress: DetailProgress | null;
  canTranslate: boolean;
  isTranslating: boolean;
  deletionBlockers: ILocalProject[];
  alsoRemoves: ILocalProject[];
  origin?: ContentOrigin;
  dependentCount?: number;
  latestVersion: ModVersion | null;
  isEnabled: boolean;
  canToggle: boolean;
  fileMissing: boolean;
  isInstalling: boolean;
  onToggleEnabled: (enabled: boolean) => void;
  onFetch: () => void;
  onUpdate: () => void;
  moreActions: ContentActionSections;
  onMenuAction: (action: ContentAction) => void;
  findInstalled: (project: IProject) => ILocalProject | undefined;
  width: number;
  clampWidth: (width: number) => number;
  onResizeEnd: (width: number) => void;
  onResetWidth: () => void;
  relations?: ModRelations | null;
  relationsScanning?: boolean;
  onLoadRelations?: () => void;
  onOpenInstalled?: (mod: ILocalProject) => void;
  onAuthor?: (author: IProjectAuthor) => void;
  onBack: () => void;
  onClose: () => void;
  onSelectVersion: (version: ModVersion) => void;
  onInstall: (version: ModVersion) => void;
  onDelete: () => void;
  onOpenDependency: (project: IProject) => void;
  onOpenLink: (href: string) => Promise<boolean>;
  onTranslate: () => void;
  onRetry: () => void;
}) {
  const { t } = useTranslation();
  const [tab, setTab] = useState("about");
  const [changelogOpen, setChangelogOpen] = useState(false);

  const detail = project ?? entry.project;
  const title = displayTitle(detail?.title ?? entry.title);
  const description = detail?.description ?? entry.description;
  const body = (detail?.body || "").trim();
  const gallery = useMemo(
    () => (detail?.gallery ?? []).filter((image) => !!image?.url),
    [detail],
  );
  const stats = detail?.stats ?? entry.stats;
  const author = project?.author ?? entry.project?.author;
  const changelog = useVersionChangelog({
    provider: entry.provider,
    projectId: entry.id,
    version: selectedVersion,
  });
  const changelogText = useTranslatableText(changelog.key, changelog.text);
  const dependencyList = useMemo(
    () =>
      dependencyRows({
        declared: selectedVersion?.dependencies ?? [],
        relations,
        findInstalled,
        isInstalled: Boolean(entry.installed),
      }),
    [entry.installed, findInstalled, relations, selectedVersion],
  );

  useEffect(() => {
    setTab("about");
    setChangelogOpen(false);
  }, [entry.key]);

  useEffect(() => {
    if (tab === "deps" && relations) onLoadRelations?.();
  }, [tab, entry.key, relations, onLoadRelations]);

  const asideRef = useRef<HTMLElement | null>(null);

  const startResize = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    event.preventDefault();

    const handle = event.currentTarget;
    const startX = event.clientX;
    const startWidth = asideRef.current?.offsetWidth ?? width;
    let next = startWidth;

    handle.setPointerCapture(event.pointerId);
    document.body.style.cursor = "col-resize";

    const onMove = (move: globalThis.PointerEvent) => {
      next = clampWidth(startWidth + (startX - move.clientX));
      if (asideRef.current) asideRef.current.style.width = `${next}px`;
    };
    const onEnd = () => {
      handle.removeEventListener("pointermove", onMove);
      handle.removeEventListener("pointerup", onEnd);
      handle.removeEventListener("pointercancel", onEnd);
      document.body.style.cursor = "";
      onResizeEnd(next);
    };

    handle.addEventListener("pointermove", onMove);
    handle.addEventListener("pointerup", onEnd);
    handle.addEventListener("pointercancel", onEnd);
  };

  const installed = entry.installed;
  const isInstalled = Boolean(installed);
  const isCurrentInstalled =
    isInstalled && selectedVersion?.id === installedVersionId;
  const providerLabel =
    PROVIDER_LABELS[entry.provider] ?? t("modManager.fromDisk");

  const downloads = formatCompactNumber(stats?.downloads, lang);
  const follows =
    entry.provider === Provider.MODRINTH
      ? formatCompactNumber(stats?.follows, lang)
      : null;
  const updated = formatDate(stats?.dateModified, lang);
  const versionLabel = installed
    ? (installedVersionLabel(installed, gameVersion) ??
      installed.version?.id ??
      null)
    : null;
  const latestRaw = latestVersion
    ? latestVersion.versionNumber || latestVersion.name
    : null;
  const change =
    latestRaw && installed
      ? versionChange(installed, latestRaw, gameVersion)
      : null;
  const latestLabel = change?.to ?? latestRaw;

  const facts: KeyValueItem[] = isInstalled
    ? [
        ...(versionLabel
          ? [
              {
                id: "version",
                label: t("modManager.facts.version"),
                hint: latestRaw ? `${versionLabel} → ${latestRaw}` : versionLabel,
                value: latestLabel ? (
                  <span className="flex min-w-0 items-center justify-end gap-1">
                    <span className="truncate">{change?.from ?? versionLabel}</span>
                    <span className="shrink-0 text-success">→ {latestLabel}</span>
                  </span>
                ) : (
                  versionLabel
                ),
              },
            ]
          : []),
        {
          id: "side",
          label: t("modManager.facts.side"),
          value: t(`modManager.sides.${entry.side}`),
        },
        ...(origin
          ? [
              {
                id: "origin",
                label: t("modManager.facts.origin"),
                value: t(`modManager.origin.${origin}`),
                hint: t(`modManager.origin.${origin}Hint`),
              },
            ]
          : []),
        ...(dependentCount !== undefined && dependentCount > 0
          ? [
              {
                id: "dependents",
                label: t("modManager.facts.dependents"),
                value: t("modManager.modsCount", { count: dependentCount }),
              },
            ]
          : []),
        ...(entry.size > 0
          ? [
              {
                id: "size",
                label: t("modManager.facts.size"),
                value: formatBytes(entry.size, sizeUnits, 1),
              },
            ]
          : []),
        ...(entry.fileName
          ? [
              {
                id: "file",
                label: t("modManager.facts.file"),
                value: entry.fileName,
                mono: true,
              },
            ]
          : []),
      ]
    : [
        ...(downloads
          ? [
              {
                id: "downloads",
                label: t("modManager.facts.downloads"),
                value: downloads,
              },
            ]
          : []),
        ...(follows
          ? [
              {
                id: "follows",
                label: t("modManager.facts.follows"),
                value: follows,
              },
            ]
          : []),
        ...(updated
          ? [
              {
                id: "updated",
                label: t("modManager.statsUpdated"),
                value: updated,
              },
            ]
          : []),
      ];

  const deleteHint =
    lockedHint ??
    (deletionBlockers.length > 0
      ? `${t("modManager.requiredBy")}: ${deletionBlockers
          .map((item) => displayTitle(item.title))
          .join(", ")}`
      : alsoRemoves.length > 0
        ? `${t("modManager.alsoRemoves")}: ${alsoRemoves
            .map((item) => displayTitle(item.title))
            .join(", ")}`
        : undefined);

  const primary =
    isModpacks || !isInstalled
      ? {
          label: t("common.install"),
          icon: <Plus />,
          disabled: !selectedVersion,
          run: () => selectedVersion && onInstall(selectedVersion),
        }
      : !isCurrentInstalled && selectedVersion
        ? {
            label: t("modManager.switchTo", {
              version: selectedVersion.versionNumber || selectedVersion.name,
            }),
            icon: <ArrowRightLeft />,
            disabled: false,
            run: () => onInstall(selectedVersion),
          }
        : fileMissing
          ? {
              label: t(
                isInstalling ? "modManager.installing" : "modManager.install",
              ),
              icon: isInstalling ? (
                <Loader2 className="animate-spin" />
              ) : (
                <Plus />
              ),
              disabled: isInstalling,
              run: onFetch,
            }
          : latestLabel && !entry.pendingRemoved
            ? {
                label: t("modManager.updateTo", { version: latestLabel }),
                icon: <CircleArrowUp />,
                disabled: false,
                run: onUpdate,
              }
            : null;

  return (
    <aside
      ref={asideRef}
      style={{ width }}
      aria-label={title}
      className="surface-lit relative flex shrink-0 flex-col overflow-hidden rounded-xl bg-surface-2"
    >
      <div
        role="separator"
        aria-orientation="vertical"
        aria-label={t("modManager.detailResize")}
        tabIndex={0}
        onPointerDown={startResize}
        onDoubleClick={onResetWidth}
        onKeyDown={(event) => {
          if (event.key === "ArrowLeft") onResizeEnd(width + 24);
          else if (event.key === "ArrowRight") onResizeEnd(width - 24);
          else if (event.key === "Home") onResetWidth();
          else return;
          event.preventDefault();
        }}
        className="absolute inset-y-3 left-0 z-20 w-1.5 cursor-col-resize rounded-full transition-colors hover:bg-primary/40 focus-visible:bg-primary/40 focus-visible:outline-none"
      />

      <header className="flex shrink-0 items-start gap-3 px-4 pt-4 pb-3">
        {canGoBack && (
          <Hint content={t("shell.back")}>
            <Button
              size="icon-sm"
              variant="ghost"
              className="-ml-2"
              aria-label={t("shell.back")}
              onClick={onBack}
            >
              <ChevronLeft />
            </Button>
          </Hint>
        )}
        <div className="flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-surface-3 text-faint">
          <ProjectIcon
            src={entry.iconUrl}
            size={48}
            fallback={<Package className="size-5" />}
          />
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-0.5 pt-0.5">
          <Hint content={title} variant="text" truncatedOnly>
            <h2 className="min-w-0 truncate text-base font-semibold text-foreground select-text">
              {title}
            </h2>
          </Hint>
          <span className="flex min-w-0 items-center gap-1 text-xs text-muted-foreground">
            {author &&
              (onAuthor ? (
                <Hint
                  content={t("modManager.authorProjects", {
                    name: author.name,
                  })}
                  className="max-w-64"
                >
                  <button
                    type="button"
                    className="min-w-0 truncate transition-colors hover:text-foreground"
                    onClick={() => onAuthor(author)}
                  >
                    {author.name}
                  </button>
                </Hint>
              ) : (
                <Hint content={author.name} variant="text" truncatedOnly>
                  <span className="min-w-0 truncate">{author.name}</span>
                </Hint>
              ))}
            {author && <span aria-hidden>·</span>}
            <span className="shrink-0">{providerLabel}</span>
          </span>
        </div>
        {moreActions.length > 0 && (
          <DropdownMenu>
            <Hint content={t("common.more")}>
              <DropdownMenuTrigger asChild>
                <Button
                  size="icon-sm"
                  variant="ghost"
                  aria-label={t("common.more")}
                >
                  <Ellipsis />
                </Button>
              </DropdownMenuTrigger>
            </Hint>
            <DropdownMenuContent align="end" className="min-w-52">
              <ContentMenuItems
                menu="dropdown"
                sections={moreActions}
                onAction={onMenuAction}
              />
            </DropdownMenuContent>
          </DropdownMenu>
        )}
        <Hint content={t("common.close")}>
          <Button
            size="icon-sm"
            variant="ghost"
            className="-mr-2"
            aria-label={t("common.close")}
            onClick={onClose}
          >
            <X />
          </Button>
        </Hint>
      </header>

      {!isLoading && error ? (
        <Empty className="flex-1 gap-3 px-6">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <CircleAlert className="text-destructive" />
            </EmptyMedia>
            <EmptyTitle>{t("modManager.notFoundMod")}</EmptyTitle>
            <EmptyDescription>{t("modManager.notFoundModHint")}</EmptyDescription>
          </EmptyHeader>
          <Button variant="outline" onClick={onRetry}>
            {t("common.retry")}
          </Button>
        </Empty>
      ) : (
        <>
          <div className="flex shrink-0 flex-col gap-3 px-4 pb-3">
            {isLoading && !description ? (
              <TextLinesSkeleton widths={["w-11/12", "w-3/5"]} />
            ) : (
              description && (
                <Hint content={description} variant="text" truncatedOnly>
                  <p className="line-clamp-2 text-body text-muted-foreground select-text [overflow-wrap:anywhere]">
                    {description}
                  </p>
                </Hint>
              )
            )}

            {canEdit && isLoading && (
              <div aria-hidden className="flex items-center gap-2">
                <Skeleton className="h-9 min-w-0 flex-1 rounded-lg" />
                {canToggle && (
                  <Skeleton className="mx-1 h-[1.15rem] w-8 shrink-0 rounded-full" />
                )}
                {isInstalled && !isModpacks && !entry.pendingRemoved && (
                  <Skeleton className="size-9 shrink-0 rounded-lg" />
                )}
              </div>
            )}

            {canEdit && !isLoading && (
              <div className="flex items-center gap-2">
                {primary ? (
                  <Hint content={lockedHint} wrapperClassName="min-w-0 flex-1">
                    <Button
                      variant="outline"
                      className="min-w-0 flex-1 shrink"
                      disabled={isBusy || Boolean(lockedHint) || primary.disabled}
                      onClick={primary.run}
                    >
                      {isBusy ? <Loader2 className="animate-spin" /> : primary.icon}
                      <Hint content={primary.label} variant="text" truncatedOnly>
                        <span className="truncate">{primary.label}</span>
                      </Hint>
                    </Button>
                  </Hint>
                ) : (
                  <span className="flex h-9 min-w-0 flex-1 items-center gap-1.5 text-body text-success">
                    <PackageCheck className="size-4 shrink-0" />
                    <span className="truncate">{t("modManager.installed")}</span>
                  </span>
                )}

                {canToggle && (
                  <Hint
                    content={
                      lockedHint ??
                      t(isEnabled ? "modManager.disable" : "modManager.enable")
                    }
                  >
                    <span className="inline-flex">
                      <Switch
                        checked={isEnabled}
                        disabled={isBusy || Boolean(lockedHint)}
                        aria-label={t(
                          isEnabled ? "modManager.disable" : "modManager.enable",
                        )}
                        className="mx-1"
                        onCheckedChange={onToggleEnabled}
                      />
                    </span>
                  </Hint>
                )}

                {isInstalled && !isModpacks && !entry.pendingRemoved && (
                  <Hint
                    content={deleteHint ?? t("common.delete")}
                    className="max-w-64"
                  >
                    <Button
                      size="icon"
                      variant="outline"
                      className="hover:text-destructive"
                      disabled={isBusy || Boolean(lockedHint)}
                      aria-label={t("common.delete")}
                      onClick={onDelete}
                    >
                      <Trash2 />
                    </Button>
                  </Hint>
                )}
              </div>
            )}

            <Collapse show={Boolean(progress)}>
              {progress ? (
                <div className="flex flex-col gap-1">
                  <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
                    <Hint content={progress.label} variant="text" truncatedOnly>
                      <span className="truncate">{progress.label}</span>
                    </Hint>
                    {progress.percent != null && (
                      <span className="shrink-0 tabular-nums">
                        {progress.percent}%
                      </span>
                    )}
                  </div>
                  <Progress value={progress.percent ?? 100} max={100} />
                </div>
              ) : null}
            </Collapse>
          </div>

          <Tabs
            value={tab}
            onValueChange={setTab}
            className="flex min-h-0 flex-1 flex-col gap-0 overflow-hidden"
          >
            <TabsList
              variant="line"
              className="h-9 w-full shrink-0 justify-start gap-0 p-0 px-2"
            >
              <TabsTrigger value="about" className={TAB_CLASS}>
                <span className="truncate">{t("modManager.overviewTab")}</span>
              </TabsTrigger>
              <TabsTrigger value="versions" className={TAB_CLASS}>
                <span className="truncate">{t("modManager.versionsTab")}</span>
                {versions.length > 0 && (
                  <span className="text-xs text-faint tabular-nums">
                    {versions.length}
                  </span>
                )}
              </TabsTrigger>
              {!isModpacks && (
                <TabsTrigger value="deps" className={TAB_CLASS}>
                  <span className="truncate">
                    {t("modManager.relations.tab")}
                  </span>
                  {dependencyList.length > 0 && (
                    <span className="text-xs text-faint tabular-nums">
                      {dependencyList.length}
                    </span>
                  )}
                </TabsTrigger>
              )}
            </TabsList>

            <TabsContent
              value="about"
              className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-4 pt-3 pb-4"
            >
              {facts.length > 0 && <KeyValue items={facts} />}

              {gallery.length > 0 && (
                <ProjectGallery gallery={gallery} title={title} />
              )}

              {(changelog.status === "ready" ||
                changelog.status === "loading") && (
                <section className="flex flex-col">
                  <div className="flex min-h-6 items-center gap-1">
                    <button
                      type="button"
                      aria-expanded={changelogOpen}
                      onClick={() => setChangelogOpen((open) => !open)}
                      className="-mx-1 flex min-w-0 flex-1 items-center gap-1 rounded-md px-1 text-left focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                    >
                      <GitCompareArrows className="size-4 shrink-0 text-muted-foreground" />
                      <Hint
                        content={`${t("modManager.changelog")}${selectedVersion?.name ? ` · ${selectedVersion.name}` : ""}`}
                        variant="text"
                        truncatedOnly
                      >
                        <h3 className="min-w-0 flex-1 truncate text-sm font-semibold text-foreground">
                          {t("modManager.changelog")}
                          {selectedVersion?.name ? (
                            <span className="font-normal text-faint">
                              {" "}
                              · {selectedVersion.name}
                            </span>
                          ) : null}
                        </h3>
                      </Hint>
                      <ChevronDown
                        className={cn(
                          "size-4 shrink-0 text-faint transition-transform duration-(--dur) ease-swift",
                          changelogOpen && "rotate-180",
                        )}
                      />
                    </button>
                    {changelogOpen && changelogText.canTranslate && (
                      <TranslateToggle
                        isTranslated={changelogText.isTranslated}
                        isTranslating={changelogText.isTranslating}
                        onToggle={() => void changelogText.toggle()}
                      />
                    )}
                  </div>
                  <Collapse show={changelogOpen}>
                    <div className="max-h-40 overflow-y-auto pt-1.5">
                      {changelog.status === "loading" ? (
                        <TextLinesSkeleton
                          widths={["w-11/12", "w-3/4", "w-5/6"]}
                        />
                      ) : (
                        <ProjectBody
                          key={`changelog-${changelog.key}-${changelogText.isTranslated}`}
                          body={changelogText.text}
                          baseUrl={detail?.url}
                          onLink={onOpenLink}
                        />
                      )}
                    </div>
                  </Collapse>
                </section>
              )}

              {isLoading && !body && (
                <section aria-hidden className="flex flex-col gap-1.5">
                  <div className="flex min-h-6 items-center gap-1">
                    <AlignLeft className="size-4 shrink-0 text-muted-foreground" />
                    <h3 className="min-w-0 flex-1 truncate text-sm font-semibold text-foreground">
                      {t("common.description")}
                    </h3>
                  </div>
                  <TextLinesSkeleton
                    widths={["w-full", "w-11/12", "w-5/6", "w-full", "w-2/3"]}
                  />
                </section>
              )}

              {body && (
                <section className="flex flex-col gap-1.5">
                  <div className="flex min-h-6 items-center gap-1">
                    <AlignLeft className="size-4 shrink-0 text-muted-foreground" />
                    <h3 className="min-w-0 flex-1 truncate text-sm font-semibold text-foreground">
                      {t("common.description")}
                    </h3>
                    {canTranslate && (
                      <Hint content={t("modManager.translate")}>
                        <Button
                          size="icon-xs"
                          variant="ghost"
                          className="text-faint"
                          disabled={isTranslating}
                          aria-label={t("modManager.translate")}
                          onClick={onTranslate}
                        >
                          {isTranslating ? (
                            <Loader2 className="animate-spin" />
                          ) : (
                            <Languages />
                          )}
                        </Button>
                      </Hint>
                    )}
                  </div>
                  <ProjectBody
                    key={`body-${entry.key}-${body.length}`}
                    body={body}
                    baseUrl={detail?.url}
                    onLink={onOpenLink}
                  />
                </section>
              )}
            </TabsContent>

            <TabsContent
              value="versions"
              className="min-h-0 flex-1 overflow-hidden"
            >
              {isLoading && versions.length === 0 ? (
                <VersionRowsSkeleton />
              ) : versions.length === 0 ? (
                <p className="px-4 py-6 text-center text-body text-muted-foreground">
                  {t("common.notFound")}
                </p>
              ) : (
                <VersionList
                  versions={versions}
                  selectedVersionId={selectedVersion?.id ?? null}
                  installedVersionId={installedVersionId}
                  lang={lang}
                  onSelect={onSelectVersion}
                />
              )}
            </TabsContent>

            <TabsContent
              value="deps"
              className="flex min-h-0 flex-1 flex-col overflow-y-auto px-4 pt-3 pb-4"
            >
              <ModDependencies
                rows={dependencyList}
                isScanning={relationsScanning || isLoading}
                error={depsError}
                disabled={isBusy}
                onRetry={onRetry}
                onOpen={(row) => {
                  if (row.installed && onOpenInstalled) onOpenInstalled(row.installed);
                  else if (row.project) onOpenDependency(row.project);
                }}
              />
            </TabsContent>
          </Tabs>
        </>
      )}
    </aside>
  );
}

function VersionList({
  versions,
  selectedVersionId,
  installedVersionId,
  lang,
  onSelect,
}: {
  versions: ModVersion[];
  selectedVersionId: string | null;
  installedVersionId: string | null;
  lang: string;
  onSelect: (version: ModVersion) => void;
}) {
  const { t } = useTranslation();
  const [scrollElement, setScrollElement] = useState<HTMLDivElement | null>(
    null,
  );

  const virtualizer = useVirtualizer({
    count: versions.length,
    getScrollElement: () => scrollElement,
    estimateSize: () => VERSION_ROW_HEIGHT,
    overscan: 6,
  });

  return (
    <div
      ref={setScrollElement}
      className="h-full min-h-0 overflow-y-auto px-2 py-2"
    >
      <div
        role="listbox"
        aria-label={t("modManager.versionsTab")}
        className="relative w-full"
        style={{ height: `${virtualizer.getTotalSize()}px` }}
      >
        {virtualizer.getVirtualItems().map((virtualRow) => {
          const version = versions[virtualRow.index];
          const isSelected = version.id === selectedVersionId;
          const isInstalledVersion = version.id === installedVersionId;

          return (
            <div
              key={version.id}
              className="absolute top-0 left-0 w-full px-1"
              style={{
                height: `${virtualRow.size}px`,
                transform: `translateY(${virtualRow.start}px)`,
              }}
            >
              <button
                type="button"
                role="option"
                aria-selected={isSelected}
                onClick={() => onSelect(version)}
                className="flex h-12 w-full min-w-0 items-center gap-2 rounded-lg px-2 text-left transition-colors hover:bg-surface-3 aria-selected:bg-row-selected"
              >
                <div className="flex min-w-0 flex-1 flex-col">
                  <Hint content={version.name} variant="text" truncatedOnly>
                    <span className="truncate text-body text-foreground">
                      {version.name}
                    </span>
                  </Hint>
                  <span className="flex items-center gap-1.5 text-xs text-faint">
                    <span className={releaseTypeClass(version.releaseType)}>
                      {version.releaseType
                        ? t(`modManager.releaseTypes.${version.releaseType}`)
                        : t("modManager.releaseTypes.release")}
                    </span>
                    {formatDate(version.datePublished, lang) ?? ""}
                  </span>
                </div>

                {isInstalledVersion && (
                  <PackageCheck className="size-4 shrink-0 text-success" />
                )}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
