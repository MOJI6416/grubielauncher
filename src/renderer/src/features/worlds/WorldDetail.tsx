import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { useTranslation } from "react-i18next";
import { Check, Ellipsis, Loader2, Play, X } from "@/components/icons";
import { IWorld } from "@/types/World";
import { ILocalProject } from "@/types/ModManager";
import { Version } from "@renderer/classes/Version";
import { Button } from "@/components/ui/button";
import { Hint } from "@renderer/components/Hint";
import { Input } from "@/components/ui/input";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { showFailureToast } from "@renderer/utilities/failures";
import { cn } from "@/lib/utils";
import { isWorldNameValid } from "./worldFacts";
import { DatapackOption } from "./useWorldsData";
import { WorldIcon } from "./WorldIcon";
import { WorldOverviewTab } from "./WorldOverviewTab";
import { WorldStatsTab } from "./WorldStatsTab";
import { WorldDatapacksTab } from "./WorldDatapacksTab";
import { WorldBackupsTab } from "./WorldBackupsTab";
import { WorldChunksTab } from "./WorldChunksTab";
import { SlidingIndicator } from "@renderer/components/SlidingIndicator";
import { useSlidingIndicator } from "@renderer/utilities/useSlidingIndicator";
import { WorldActions, WorldMenuItems } from "./worldActions";
import { useWorldAdvancements } from "./WorldAdvancements";

const api = window.api;

const TABS = [
  "overview",
  "stats",
  "datapacks",
  "chunks",
  "backups",
] as const;

export type WorldTab = (typeof TABS)[number];

export function WorldDetail({
  world,
  version,
  isOwner,
  isVersionRunning,
  sizeBytes,
  backupCount,
  takenNames,
  datapackOptions,
  mods,
  locale,
  actions,
  renameRequested,
  initialTab,
  onRenameHandled,
  onPlay,
  onRenamed,
  onRefresh,
  onWorldPatched,
}: {
  world: IWorld;
  version: Version;
  isOwner: boolean;
  isVersionRunning: boolean;
  sizeBytes: number | null;
  backupCount: number;
  takenNames: string[];
  datapackOptions: DatapackOption[];
  mods: ILocalProject[] | undefined;
  locale: string;
  actions: WorldActions;
  renameRequested: boolean;
  initialTab?: WorldTab;
  onRenameHandled: () => void;
  onPlay: () => void;
  onRenamed: (nextPath: string) => void;
  onRefresh: () => void;
  onWorldPatched: (patch: Partial<IWorld>) => void;
}) {
  const { t } = useTranslation();
  const [tab, setTab] = useState<WorldTab>(initialTab ?? "overview");
  const tabIndicator = useSlidingIndicator<HTMLDivElement>();
  const [editValue, setEditValue] = useState<string | null>(null);
  const [isRenaming, setIsRenaming] = useState(false);

  const nameInputRef = useRef<HTMLInputElement>(null);
  const keepFocusRef = useRef(false);
  const isEditing = editValue !== null;

  useEffect(() => {
    if (!isEditing) return;

    const timer = window.setTimeout(() => {
      nameInputRef.current?.focus();
      nameInputRef.current?.select();
    }, 0);

    return () => window.clearTimeout(timer);
  }, [isEditing]);

  useEffect(() => {
    if (!renameRequested) return;
    onRenameHandled();
    if (!actions.isLocked(world)) setEditValue(world.name);
  }, [actions, onRenameHandled, renameRequested, world]);

  const isLocked = actions.isLocked(world);
  const advancements = useWorldAdvancements(
    world,
    version.version.version.id,
  );
  const canPlay = Boolean(version.isQuickPlaySingleplayer) && !isVersionRunning;
  const otherNames = takenNames.filter((name) => name !== world.name);

  const lockReason = isVersionRunning
    ? t("worlds.disabledWhileRunning")
    : world.isDownloaded
      ? t("worlds.downloadedHint")
      : !isOwner
        ? t("worlds.notOwnerHint")
        : undefined;

  const playReason =
    !isVersionRunning && !version.isQuickPlaySingleplayer
      ? t("worlds.quickPlayUnsupported")
      : undefined;

  const handleRename = async () => {
    if (editValue === null) return;

    const nextName = editValue.trim();
    setIsRenaming(true);

    try {
      const result = await api.worlds.writeName(world.path, nextName);

      if (!result) {
        showFailureToast(t("worlds.renameError"), undefined, {
          channels: ["worlds:writeName", "fs:"],
          fallbackDescription: t("worlds.renameErrorHint"),
        });
        return;
      }

      setEditValue(null);
      onRenamed(result);
    } catch (error) {
      showFailureToast(t("worlds.renameError"), error, {
        fallbackDescription: t("worlds.renameErrorHint"),
      });
    } finally {
      setIsRenaming(false);
    }
  };

  const trimmedName = (editValue ?? "").trim();
  const canSaveName = isEditing && isWorldNameValid(trimmedName, otherNames);
  const nameError = !isEditing
    ? undefined
    : !trimmedName
      ? t("worlds.nameEmpty")
      : otherNames.includes(trimmedName)
        ? t("worlds.nameTaken")
        : undefined;

  const handleTabKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const index = TABS.indexOf(tab);
    const target =
      event.key === "ArrowRight"
        ? (index + 1) % TABS.length
        : event.key === "ArrowLeft"
          ? (index - 1 + TABS.length) % TABS.length
          : event.key === "Home"
            ? 0
            : event.key === "End"
              ? TABS.length - 1
              : null;
    if (target === null) return;

    event.preventDefault();
    setTab(TABS[target]);
    tabIndicator.containerRef.current?.querySelectorAll<HTMLButtonElement>('[role="tab"]')?.item(target)?.focus();
  };

  const meta = [
    world.hardcore
      ? t("worlds.hardcore")
      : world.gameMode
        ? t(`worlds.gameModes.${world.gameMode}`)
        : null,
    world.difficulty ? t(`worlds.difficulties.${world.difficulty}`) : null,
    world.cheats ? t("worlds.cheats") : null,
    world.versionName ?? null,
    world.isDownloaded ? t("worlds.fromCatalog") : null,
  ].filter((entry): entry is string => Boolean(entry));

  return (
    <div className="surface-lit flex min-h-0 flex-col overflow-hidden rounded-xl bg-surface-2">
      <div className="flex shrink-0 items-center gap-3 px-4 pt-3 pb-2">
        <WorldIcon
          icon={world.icon}
          size={44}
          className="size-11 rounded-lg"
          iconClassName="size-5"
        />

        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          {isEditing ? (
            <div className="flex items-center gap-1.5">
              <Input
                ref={nameInputRef}
                value={editValue ?? ""}
                className="h-8 min-w-0 flex-1"
                maxLength={64}
                aria-invalid={Boolean(nameError)}
                onChange={(event) => setEditValue(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Escape") setEditValue(null);
                  if (event.key === "Enter" && canSaveName) {
                    void handleRename();
                  }
                }}
              />
              <Hint
                content={
                  !canSaveName || isRenaming ? undefined : t("common.save")
                }
              >
                <Button
                  variant="outline"
                  size="icon-sm"
                  disabled={!canSaveName || isRenaming}
                  aria-label={t("common.save")}
                  onClick={() => void handleRename()}
                >
                  {isRenaming ? <Loader2 className="animate-spin" /> : <Check />}
                </Button>
              </Hint>
              <Hint content={t("common.cancel")}>
                <Button
                  variant="outline"
                  size="icon-sm"
                  aria-label={t("common.cancel")}
                  onClick={() => setEditValue(null)}
                >
                  <X />
                </Button>
              </Hint>
            </div>
          ) : (
            <Hint content={world.name} variant="text" truncatedOnly>
              <p className="truncate text-base font-semibold">{world.name}</p>
            </Hint>
          )}

          {nameError ? (
            <p className="truncate text-xs text-warning">{nameError}</p>
          ) : (
            <Hint content={meta.join(" · ")} variant="text" truncatedOnly>
              <p className="truncate text-body text-muted-foreground">
                {meta.map((entry, index) => (
                  <span
                    key={entry}
                    className={cn(
                      index === 0 && world.hardcore && "text-destructive",
                    )}
                  >
                    {index > 0 && " · "}
                    {entry}
                  </span>
                ))}
              </p>
            </Hint>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <Hint content={canPlay ? undefined : playReason ?? lockReason}>
            <span>
              <Button variant="outline" disabled={!canPlay} onClick={onPlay}>
                <Play />
                {t("nav.play")}
              </Button>
            </span>
          </Hint>

          <DropdownMenu>
            <Hint content={t("worlds.actions")}>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="outline"
                  size="icon"
                  aria-label={t("worlds.actions")}
                >
                  {actions.busy !== null ? (
                    <Loader2 className="animate-spin" />
                  ) : (
                    <Ellipsis />
                  )}
                </Button>
              </DropdownMenuTrigger>
            </Hint>
            <DropdownMenuContent
              align="end"
              className="min-w-56"
              onCloseAutoFocus={(event) => {
                if (!keepFocusRef.current) return;
                keepFocusRef.current = false;
                event.preventDefault();
              }}
            >
              <WorldMenuItems
                menu="dropdown"
                world={world}
                version={version}
                isOwner={isOwner}
                isVersionRunning={isVersionRunning}
                actions={actions}
                onRename={() => {
                  keepFocusRef.current = true;
                  setEditValue(world.name);
                }}
              />
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-3 border-b border-border px-4">
        <div
          ref={tabIndicator.containerRef}
          role="tablist"
          aria-label={t("worlds.title")}
          onKeyDown={handleTabKeyDown}
          className="relative flex shrink-0 items-center gap-4"
        >
          {TABS.map((entry) => {
            const count =
              entry === "datapacks"
                ? world.datapacks.length
                : entry === "backups"
                  ? backupCount
                  : 0;

            return (
              <button
                key={entry}
                type="button"
                role="tab"
                aria-selected={tab === entry}
                tabIndex={tab === entry ? 0 : -1}
                data-indicator-active={tab === entry}
                onClick={() => setTab(entry)}
                className="-mb-px flex h-9 items-center gap-1.5 border-b-2 border-transparent text-body font-medium whitespace-nowrap text-muted-foreground transition-colors outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset aria-selected:text-foreground"
              >
                {t(`worlds.tabs.${entry}`)}
                {count > 0 && (
                  <span className="text-xs text-faint tabular-nums">
                    {count}
                  </span>
                )}
              </button>
            );
          })}
          <SlidingIndicator indicator={tabIndicator} variant="underline" />
        </div>

        {lockReason && (
          <Hint content={lockReason} variant="text" truncatedOnly>
            <span className="ml-auto min-w-0 truncate text-xs text-faint">
              {lockReason}
            </span>
          </Hint>
        )}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto p-4">
        {tab === "overview" && (
          <WorldOverviewTab
            world={world}
            version={version}
            sizeBytes={sizeBytes}
            locale={locale}
            advancements={advancements}
            onOpenStats={() => setTab("stats")}
          />
        )}
        {tab === "stats" && (
          <WorldStatsTab
            world={world}
            locale={locale}
            advancements={advancements}
            mods={mods}
          />
        )}
        {tab === "datapacks" && (
          <WorldDatapacksTab
            world={world}
            version={version}
            options={datapackOptions}
            disabled={isLocked}
            lockReason={lockReason}
            onChange={(datapacks) => onWorldPatched({ datapacks })}
          />
        )}
        {tab === "chunks" && (
          <WorldChunksTab
            world={world}
            locked={isLocked}
            lockReason={lockReason}
            locale={locale}
            onChanged={onRefresh}
          />
        )}
        {tab === "backups" && (
          <WorldBackupsTab
            world={world}
            isVersionRunning={isVersionRunning}
            onChanged={onRefresh}
          />
        )}
      </div>
    </div>
  );
}
