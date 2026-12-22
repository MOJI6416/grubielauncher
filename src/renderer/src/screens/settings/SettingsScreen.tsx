import { useEffect, useMemo, useRef, useState } from "react";
import { useAtom, useAtomValue } from "jotai";
import { useTranslation } from "react-i18next";
import {
  Check,
  ChevronRight,
  Loader2,
  RotateCcw,
  Search,
  TriangleAlert,
} from "@/components/icons";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
  Empty,
  EmptyContent,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Hint } from "@renderer/components/Hint";
import { PageHeader } from "@renderer/components/layout/PageHeader";
import { showUndoToast } from "@renderer/utilities/undoToast";
import { navigate } from "@renderer/navigation/navigate";
import { PLATFORM } from "@renderer/utilities/platform";
import { isMotionReduced } from "@/lib/motionPreference";
import {
  SETTINGS_ENTRIES,
  SETTINGS_SECTIONS,
  changedCountBySection,
  changedEntryIds,
  defaultsPatch,
  entryDef,
  entrySection,
  isEntryAvailable,
  resolveSettingsSection,
  sectionEntryIds,
  type SettingsEntryId,
  type SettingsSectionId,
} from "@renderer/features/settings/catalog";
import {
  searchSettings,
  type SettingsSearchEntry,
} from "@renderer/features/settings/search";
import { useSettingsWriter } from "@renderer/features/settings/useSettingsWriter";
import { useSystemFacts } from "@renderer/features/settings/useSystemFacts";
import { machineDefaults } from "@renderer/features/settings/memory";
import { GameSection } from "@renderer/features/settings/GameSection";
import { DownloadsSection } from "@renderer/features/settings/DownloadsSection";
import { AppearanceSection } from "@renderer/features/settings/AppearanceSection";
import { VoiceSection } from "@renderer/features/settings/VoiceSection";
import { PrivacySection } from "@renderer/features/settings/PrivacySection";
import { StorageSection } from "@renderer/features/settings/StorageSection";
import { LauncherSection } from "@renderer/features/settings/LauncherSection";
import {
  SettingRow,
  SettingsGroup,
} from "@renderer/features/settings/SettingsPrimitives";
import {
  FLASH_MS,
  entrySelector,
  isFocusFresh,
  openSettingsEntry,
  settingsFocusAtom,
} from "@renderer/features/settings/settingsFocus";
import { themeDraftAtom } from "@renderer/features/theme/themesStore";
import { useSlidingIndicator } from "@renderer/utilities/useSlidingIndicator";
import { SlidingIndicator } from "@renderer/components/SlidingIndicator";
import { SearchField } from "@renderer/components/SearchField";
import { SETTINGS_SECTION_ICON } from "./sectionIcons";


export function SettingsScreen({
  section,
  view,
  onShowWhatsNew,
}: {
  section?: string;
  view?: string;
  onShowWhatsNew?: () => void;
}) {
  const { t } = useTranslation();
  const sectionIndicator = useSlidingIndicator<HTMLElement>();
  const { settings, status, commit } = useSettingsWriter();
  const { appVersion, totalMemoryMb } = useSystemFacts();

  const [query, setQuery] = useState("");
  const [onlyChanged, setOnlyChanged] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const [focus, setFocus] = useAtom(settingsFocusAtom);
  const isEditingTheme = useAtomValue(themeDraftAtom) !== null;

  const resolved = resolveSettingsSection(section);
  const active: SettingsSectionId = resolved ?? "game";

  useEffect(() => {
    if (!section || section === active) return;
    navigate({ name: "settings", section: active, view }, { replace: true });
  }, [section, active, view]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.code === "KeyF") {
        event.preventDefault();
        searchRef.current?.focus();
        searchRef.current?.select();
      }
    };

    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, []);

  const searchEntries = useMemo<SettingsSearchEntry[]>(
    () =>
      SETTINGS_ENTRIES.filter((entry) =>
        isEntryAvailable(entry, PLATFORM),
      ).map((entry) => ({
        id: entry.id,
        section: entry.section,
        title: t(`settings.index.${entry.id}.title`),
        keywords: t(`settings.index.${entry.id}.keywords`),
      })),
    [t],
  );

  const defaults = useMemo(() => machineDefaults(totalMemoryMb), [totalMemoryMb]);
  const changedIds = useMemo(
    () => changedEntryIds(settings, defaults),
    [settings, defaults],
  );
  const changedSet = useMemo(() => new Set(changedIds), [changedIds]);
  const changedCounts = useMemo(
    () => changedCountBySection(settings, defaults),
    [settings, defaults],
  );

  const result = useMemo(
    () => searchSettings(searchEntries, query),
    [searchEntries, query],
  );

  useEffect(() => {
    if (changedIds.length === 0) setOnlyChanged(false);
  }, [changedIds.length]);

  useEffect(() => {
    if (!isEditingTheme) return;
    setQuery("");
    setOnlyChanged(false);
  }, [isEditingTheme]);

  const isFiltering =
    !isEditingTheme && (query.trim().length > 0 || onlyChanged);

  const matchedIds = useMemo(() => {
    if (!onlyChanged) return result.matchedIds;
    return new Set([...result.matchedIds].filter((id) => changedSet.has(id)));
  }, [result.matchedIds, onlyChanged, changedSet]);

  const linkMatches = useMemo(
    () =>
      query.trim()
        ? [...matchedIds].filter((id) => entryDef(id)?.link)
        : [],
    [query, matchedIds],
  );

  const visibleSections = useMemo(() => {
    if (!isFiltering) return SETTINGS_SECTIONS;
    const found = new Set(
      [...matchedIds]
        .filter((id) => !entryDef(id)?.link)
        .map((id) => entrySection(id)),
    );
    return SETTINGS_SECTIONS.filter((id) => found.has(id));
  }, [isFiltering, matchedIds]);

  useEffect(() => {
    if (!isFiltering) return;
    if (visibleSections.length === 0) return;
    if (visibleSections.includes(active)) return;
    navigate(
      { name: "settings", section: visibleSections[0] },
      { replace: true },
    );
  }, [isFiltering, visibleSections, active]);

  useEffect(() => {
    if (!focus) return;
    if (!isFocusFresh(focus)) {
      setFocus(null);
      return;
    }
    if (entrySection(focus.id) !== active) return;
    if (isFiltering && !matchedIds.has(focus.id)) {
      setQuery("");
      setOnlyChanged(false);
      return;
    }

    let frame = 0;
    let tries = 0;
    const reveal = () => {
      const matches = [
        ...(contentRef.current?.querySelectorAll<HTMLElement>(
          entrySelector(focus.id),
        ) ?? []),
      ];
      const target =
        matches.find(
          (element) =>
            element.dataset.settingsEntry?.split(" ")[0] === focus.id,
        ) ?? matches[0];
      if (!target) {
        tries += 1;
        if (tries < 90) frame = requestAnimationFrame(reveal);
        else setFocus(null);
        return;
      }

      target.scrollIntoView({
        block: "center",
        behavior: isMotionReduced() ? "auto" : "smooth",
      });
      target.setAttribute("data-flash", "");
      window.setTimeout(() => target.removeAttribute("data-flash"), FLASH_MS);
      target
        .querySelector<HTMLElement>(
          "button:not([disabled]), input:not([disabled]), [role=switch], [role=combobox]",
        )
        ?.focus({ preventScroll: true });
      setFocus(null);
    };

    frame = requestAnimationFrame(reveal);
    return () => cancelAnimationFrame(frame);
  }, [focus, active, isFiltering, matchedIds, setFocus]);

  const visible = (id: SettingsEntryId) =>
    !isFiltering || matchedIds.has(id);
  const isChanged = (id: SettingsEntryId) => changedSet.has(id);
  const reset = (id: SettingsEntryId) => {
    void commit(defaultsPatch(settings, [id], defaults));
  };

  const resetAll = () => {
    const patch = defaultsPatch(settings, changedIds, defaults);
    const previous = Object.fromEntries(
      Object.keys(patch).map((key) => [key, settings[key as keyof typeof settings]]),
    ) as Partial<typeof settings>;
    void commit(patch);
    showUndoToast(t("settings.resetAllDone"), () => void commit(previous), {
      id: "settings-reset-all",
    });
  };

  const clearFilters = () => {
    setQuery("");
    setOnlyChanged(false);
  };

  const sectionProps = {
    settings,
    commit: (patch: Parameters<typeof commit>[0]) => void commit(patch),
    visible,
    query: result.query,
    isChanged,
    reset,
  };

  const sectionHasVisibleRows = sectionEntryIds(active).some(visible);
  const showEmpty = isFiltering && !sectionHasVisibleRows;

  return (
    <div className="flex h-full min-h-0 flex-col gap-4">
      <PageHeader
        title={t("settings.title")}
        meta={<SaveIndicator status={status} />}
        actions={
          !isEditingTheme && (
            <>
              <Button
                variant="outline"
                size="sm"
                aria-pressed={onlyChanged}
                disabled={changedIds.length === 0}
                onClick={() => setOnlyChanged((value) => !value)}
                className={cn(
                  "text-muted-foreground",
                  onlyChanged && "bg-row-selected text-foreground",
                )}
              >
                <span className="size-1.5 rounded-full bg-info" />
                {t("settings.onlyChanged")}
                <span className="tabular-nums text-faint">
                  {changedIds.length}
                </span>
              </Button>
              <Hint content={t("settings.resetAll")}>
                <Button
                  variant="outline"
                  size="icon-sm"
                  className="text-muted-foreground"
                  aria-label={t("settings.resetAll")}
                  disabled={changedIds.length === 0}
                  onClick={resetAll}
                >
                  <RotateCcw />
                </Button>
              </Hint>
              <SearchField
                ref={searchRef}
                className="w-64"
                inputClassName="text-sm"
                value={query}
                onValueChange={setQuery}
                clearLabel={t("settings.search.clear")}
                placeholder={t("settings.search.placeholder")}
                aria-label={t("settings.search.placeholder")}
              />
            </>
          )
        }
      />

      <div className="flex min-h-0 flex-1 gap-6">
        <nav
          ref={sectionIndicator.containerRef}
          aria-label={t("settings.title")}
          className="surface-lit relative flex w-48 shrink-0 flex-col gap-0.5 overflow-x-hidden overflow-y-auto rounded-xl bg-surface-2 p-1.5"
        >
          <SlidingIndicator
            indicator={sectionIndicator}
            variant="fill"
            className="rounded-lg bg-row-selected"
          />
          {SETTINGS_SECTIONS.map((id) => {
            const Icon = SETTINGS_SECTION_ICON[id];
            const isDimmed = isFiltering && !visibleSections.includes(id);
            const count = isFiltering
              ? [...matchedIds].filter(
                  (entry) =>
                    !entryDef(entry)?.link && entrySection(entry) === id,
                ).length
              : changedCounts[id];

            return (
              <button
                key={id}
                type="button"
                aria-current={active === id ? "page" : undefined}
                data-indicator-active={active === id}
                onClick={() =>
                  navigate({ name: "settings", section: id }, { replace: true })
                }
                className={cn(
                  "relative flex h-9 shrink-0 items-center gap-2 rounded-lg px-3 text-sm font-medium transition-colors",
                  active === id
                    ? "text-foreground"
                    : "text-muted-foreground hover:bg-row-hover hover:text-foreground",
                  isDimmed && "opacity-35",
                )}
              >
                <Icon className="size-4 shrink-0 text-faint" />
                <Hint
                  content={t(`settings.sections.${id}`)}
                  variant="text"
                  side="right"
                  truncatedOnly
                >
                  <span className="min-w-0 flex-1 truncate text-left">
                    {t(`settings.sections.${id}`)}
                  </span>
                </Hint>
                {count > 0 && (
                  <span
                    className={cn(
                      "shrink-0 text-xs tabular-nums",
                      isFiltering ? "text-faint" : "text-info",
                    )}
                  >
                    {count}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div
          ref={contentRef}
          className="flex min-h-0 min-w-0 flex-1 flex-col gap-4 overflow-y-auto pr-1 pb-1"
        >
          {linkMatches.length > 0 && (
            <SettingsGroup icon={Search} title={t("settings.search.elsewhere")}>
              {linkMatches.map((id) => (
                <SettingRow
                  key={id}
                  title={t(`settings.index.${id}.title`)}
                  query={result.query}
                  control={
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => openSettingsEntry(id)}
                    >
                      {t(`settings.links.${entryDef(id)?.link}`)}
                      <ChevronRight className="text-faint" />
                    </Button>
                  }
                />
              ))}
            </SettingsGroup>
          )}

          {showEmpty ? (
            linkMatches.length === 0 && (
              <EmptySearch query={query} onClear={clearFilters} />
            )
          ) : (
            <>
              {active === "game" && (
                <GameSection {...sectionProps} totalMemoryMb={totalMemoryMb} />
              )}
              {active === "downloads" && <DownloadsSection {...sectionProps} />}
              {active === "appearance" && (
                <AppearanceSection {...sectionProps} view={view} />
              )}
              {active === "voice" && <VoiceSection {...sectionProps} />}
              {active === "privacy" && <PrivacySection {...sectionProps} />}
              {active === "storage" && (
                <StorageSection visible={visible} query={result.query} />
              )}
              {active === "launcher" && (
                <LauncherSection
                  {...sectionProps}
                  view={view}
                  appVersion={appVersion}
                  totalMemoryMb={totalMemoryMb}
                  onShowWhatsNew={onShowWhatsNew}
                />
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function SaveIndicator({ status }: { status: string }) {
  const { t } = useTranslation();

  if (status === "idle") return null;

  if (status === "failed") {
    return (
      <span className="flex items-center gap-1.5 text-xs text-destructive">
        <TriangleAlert className="size-3.5" />
        {t("settings.saveFailed")}
      </span>
    );
  }

  return (
    <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
      {status === "saving" ? (
        <Loader2 className="size-3.5 animate-spin" />
      ) : (
        <Check className="size-3.5 text-success" />
      )}
      {status === "saving" ? t("settings.saving") : t("settings.saved")}
    </span>
  );
}

function EmptySearch({
  query,
  onClear,
}: {
  query: string;
  onClear: () => void;
}) {
  const { t } = useTranslation();

  return (
    <Empty className="surface-lit h-full rounded-xl bg-surface-2">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <Search />
        </EmptyMedia>
        <EmptyTitle>
          {t("settings.search.empty", { query: query.trim() })}
        </EmptyTitle>
      </EmptyHeader>
      <EmptyContent>
        <Button variant="outline" size="sm" onClick={onClear}>
          {t("settings.search.clear")}
        </Button>
      </EmptyContent>
    </Empty>
  );
}
