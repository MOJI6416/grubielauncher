import { useEffect, useRef, useState } from "react";
import { getDefaultStore, useAtom, useAtomValue } from "jotai";
import { useTranslation } from "react-i18next";
import {
  Check,
  ChevronDown,
  ChevronRight,
  ClipboardPaste,
  FolderOpen,
  Images,
  Plus,
  SwatchBook,
} from "@/components/icons";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { toast } from "@renderer/utilities/toast";
import {
  ACCENT_IDS,
  ACCENTS,
  DEFAULT_ACCENT,
  isAccentId,
  type AccentId,
} from "@/shared/accents";
import {
  BUILT_IN_THEMES,
  DEFAULT_THEME_ID,
  MAX_USER_THEMES,
  findTheme,
  isThemeReadable,
  themePalette,
  type ThemeDefinition,
} from "@/shared/themes";
import type { TSettings } from "@/types/Settings";
import { Hint } from "@renderer/components/Hint";
import { Confirmation } from "@renderer/components/Modals/Confirmation";
import { patchSettings } from "@renderer/utilities/persistSettings";
import { showFailureToast } from "@renderer/utilities/failures";
import { showUndoToast } from "@renderer/utilities/undoToast";
import { onRadioKeyDown, radioFocusIndex } from "@renderer/utilities/radioKeys";
import { isMotionReduced } from "@/lib/motionPreference";
import { registerNavigationBlocker } from "@renderer/navigation/guards";
import { pendingNavigationAtom } from "@renderer/navigation/store";
import { isSameRoute, type Route } from "@renderer/navigation/routes";
import {
  cancelPendingNavigation,
  confirmPendingNavigation,
  navigate,
} from "@renderer/navigation/navigate";
import { ThemeCard, themeName } from "@renderer/features/theme/ThemeCard";
import { ThemeEditor } from "@renderer/features/theme/ThemeEditor";
import { ThemeCodeDialog } from "@renderer/features/theme/ThemeCodeDialog";
import { ThemeGallery } from "@renderer/features/theme/ThemeGallery";
import { publishTheme } from "@renderer/features/theme/gallery";
import {
  copyThemeCode,
  exportThemeToFile,
  importThemeFromFile,
} from "@renderer/features/theme/themeTransfer";
import {
  newThemeId,
  saveUserThemes,
  themeDraftAtom,
  userThemesAtom,
} from "@renderer/features/theme/themesStore";
import { SettingRow, SettingsGroup, SubViewHeader } from "./SettingsPrimitives";
import { leaveSubView } from "./subView";
import { HelpHint } from "@renderer/components/layout/HelpHint";
import type { SettingsEntryId } from "./catalog";
import { countFeature } from "@renderer/features/usage/usage";

const THEMES_ROUTE: Route = { name: "settings", section: "appearance" };

type AccentOption = AccentId | "theme";

function scrollIntoPanel(element: HTMLElement | null): void {
  let scroller = element?.parentElement ?? null;
  while (scroller && !/(auto|scroll)/.test(getComputedStyle(scroller).overflowY)) {
    scroller = scroller.parentElement;
  }
  if (!element || !scroller) return;
  const offset = parseFloat(getComputedStyle(element).scrollMarginTop) || 0;
  scroller.scrollTo({
    top: element.getBoundingClientRect().top - scroller.getBoundingClientRect().top + scroller.scrollTop - offset,
    behavior: isMotionReduced() ? "auto" : "smooth",
  });
}
const GALLERY_ROUTE: Route = {
  name: "settings",
  section: "appearance",
  view: "gallery",
};

export function ThemeSection({
  settings,
  commit,
  visible,
  query,
  isChanged,
  reset,
  view,
}: {
  settings: TSettings;
  commit: (patch: Partial<TSettings>) => void;
  visible: (id: SettingsEntryId) => boolean;
  query: string;
  isChanged: (id: SettingsEntryId) => boolean;
  reset: (id: SettingsEntryId) => void;
  view?: string;
}) {
  const { t } = useTranslation();
  const userThemes = useAtomValue(userThemesAtom);
  const [draft, setDraft] = useAtom(themeDraftAtom);
  const [pendingPublish, setPendingPublish] = useState<ThemeDefinition | null>(null);
  const [isCodeOpen, setCodeOpen] = useState(false);
  const [isClosing, setClosing] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const isFirstMode = useRef(true);
  const accentId = isAccentId(settings.accent) ? settings.accent : DEFAULT_ACCENT;
  const accent = ACCENTS[accentId].primary;
  const active = findTheme(settings.themeId, userThemes);
  const savedDraft = draft ? userThemes.find((theme) => theme.id === draft.id) : undefined;
  const isEditingExisting = !!savedDraft;
  const isDraftDirty =
    !!draft && (!savedDraft || JSON.stringify(savedDraft) !== JSON.stringify(draft));
  const pendingNavigation = useAtomValue(pendingNavigationAtom);
  const allThemes = [...BUILT_IN_THEMES, ...userThemes];
  const themeAccent = active.colors.accent;
  const neutralTheme = themeAccent ? { ...active, colors: { ...active.colors, accent: null } } : active;
  const accentOptions: AccentOption[] = themeAccent ? ["theme", ...ACCENT_IDS] : [...ACCENT_IDS];
  const accentChoice: AccentOption =
    themeAccent && settings.accentOverride !== active.id ? "theme" : accentId;
  const accentFocus = radioFocusIndex(accentOptions, accentChoice);
  const themeFocus = radioFocusIndex(
    allThemes.map((theme) => theme.id),
    active.id,
  );
  const mode = draft ? "editor" : view === "gallery" && !query ? "gallery" : "list";

  useEffect(() => () => getDefaultStore().set(themeDraftAtom, null), []);

  useEffect(
    () =>
      registerNavigationBlocker(
        "theme-draft",
        (target) => isDraftDirty && !(target && isSameRoute(target, THEMES_ROUTE)),
      ),
    [isDraftDirty],
  );

  useEffect(() => {
    if (view === "gallery") setDraft(null);
  }, [view, setDraft]);

  useEffect(() => {
    if (isFirstMode.current) {
      isFirstMode.current = false;
      return;
    }
    scrollIntoPanel(rootRef.current);
  }, [mode]);

  const startFrom = (base: ThemeDefinition, name: string) => {
    if (userThemes.length >= MAX_USER_THEMES) {
      toast.error(t("theme.limit", { count: MAX_USER_THEMES }));
      return;
    }
    countFeature("theme.create");
    setDraft({
      id: newThemeId(),
      name: name.slice(0, 40),
      mode: base.mode,
      colors: { ...base.colors },
      backdrop: base.backdrop ? { ...base.backdrop } : null,
    });
  };

  const select = (theme: ThemeDefinition) => {
    if (theme.id !== settings.themeId) {
      countFeature("theme.select");
      commit({ themeId: theme.id, accentOverride: "" });
    }
  };

  const chooseAccent = (option: AccentOption) => {
    if (option === "theme") {
      if (accentChoice === "theme") return;
      countFeature("theme.accentFromTheme");
      commit({ accentOverride: "" });
      return;
    }
    commit({ accent: option, accentOverride: themeAccent ? active.id : "" });
  };

  const save = async () => {
    if (!draft || !draft.name.trim() || !isThemeReadable(draft, accent)) return;
    countFeature("theme.save");
    const theme = { ...draft, name: draft.name.trim() };
    const next = userThemes.some((item) => item.id === theme.id)
      ? userThemes.map((item) => (item.id === theme.id ? theme : item))
      : [...userThemes, theme];

    if (!(await saveUserThemes(next))) {
      showFailureToast(t("settings.saveFailed"), undefined, {
        channels: ["fs:writeJSON"],
      });
      return;
    }
    try {
      await patchSettings({ themeId: theme.id });
    } catch (error) {
      showFailureToast(t("settings.saveFailed"), error, { channels: ["fs:writeJSON"] });
    }
    setDraft(null);
    toast.success(t("theme.saved"), { subject: theme.name });
  };

  const setThemeId = async (themeId: string) => {
    try {
      await patchSettings({ themeId });
    } catch (error) {
      showFailureToast(t("settings.saveFailed"), error, { channels: ["fs:writeJSON"] });
    }
  };

  const remove = async (id: string) => {
    const index = userThemes.findIndex((item) => item.id === id);
    const theme = userThemes[index];
    if (!theme) return;
    const wasActive = settings.themeId === theme.id;

    if (!(await saveUserThemes(userThemes.filter((item) => item.id !== theme.id)))) {
      showFailureToast(t("settings.saveFailed"), undefined, { channels: ["fs:writeJSON"] });
      return;
    }
    if (draft?.id === theme.id) setDraft(null);
    if (wasActive) await setThemeId(DEFAULT_THEME_ID);

    showUndoToast(
      t("theme.deleted"),
      async () => {
        const current = getDefaultStore().get(userThemesAtom);
        const restored = [...current];
        restored.splice(Math.min(index, restored.length), 0, theme);
        if (!(await saveUserThemes(restored))) {
          showFailureToast(t("settings.saveFailed"), undefined, { channels: ["fs:writeJSON"] });
          return;
        }
        if (wasActive) await setThemeId(theme.id);
      },
      { subject: theme.name },
    );
  };

  const closeEditor = () => {
    if (isDraftDirty) setClosing(true);
    else setDraft(null);
  };

  const isLeaving = isDraftDirty && (isClosing || !!pendingNavigation);

  const keepEditing = () => {
    setClosing(false);
    if (pendingNavigation) cancelPendingNavigation();
  };

  const discardDraft = () => {
    setClosing(false);
    setDraft(null);
    if (pendingNavigation) confirmPendingNavigation();
  };

  return (
    <div ref={rootRef} className="flex scroll-mt-1 flex-col gap-4">
      {mode === "editor" && draft && (
        <div>
          <SubViewHeader
            parent={t("settings.sections.appearance")}
            title={isEditingExisting ? draft.name.trim() || themeName(draft, t) : t("theme.newTheme")}
            onBack={closeEditor}
            aside={
              <Hint content={t("theme.editor.livePreview")} variant="text" truncatedOnly>
                <span className="truncate text-xs text-faint">
                  {t("theme.editor.livePreview")}
                </span>
              </Hint>
            }
          />
          <ThemeEditor
            draft={draft}
            accent={accent}
            isNew={!isEditingExisting}
            isDirty={isDraftDirty}
            onChange={setDraft}
            onSave={() => void save()}
            onCancel={() => setDraft(null)}
            onDelete={() => void remove(draft.id)}
          />
        </div>
      )}

      {mode === "gallery" && (
        <div>
          <SubViewHeader
            parent={t("settings.sections.appearance")}
            title={t("theme.gallery.tab")}
            onBack={() => leaveSubView("appearance")}
          />
          <ThemeGallery accent={accent} activeId={active.id} userThemes={userThemes} />
        </div>
      )}

      {mode === "list" && (
        <SettingsGroup icon={SwatchBook} title={t("settings.sections.themes")}>
          {visible("theme") && (
            <SettingRow
              entry="theme accent"
              title={t("theme.title")}
              query={query}
              changed={isChanged("theme")}
              onReset={() => reset("theme")}
              control={
                <Button variant="ghost" size="sm" onClick={() => navigate(GALLERY_ROUTE)}>
                  <Images />
                  {t("theme.gallery.open")}
                  <ChevronRight className="text-faint" />
                </Button>
              }
            >
              <div
                role="radiogroup"
                aria-label={t("theme.title")}
                onKeyDown={(event) =>
                  onRadioKeyDown(event, allThemes, active, select)
                }
                className="grid grid-cols-4 gap-2"
              >
                {allThemes.map((theme, index) => {
                  const isBuiltIn = BUILT_IN_THEMES.includes(theme);
                  return (
                    <ThemeCard
                      key={theme.id}
                      theme={theme}
                      accent={accent}
                      active={active.id === theme.id}
                      isBuiltIn={isBuiltIn}
                      tabIndex={index === themeFocus ? 0 : -1}
                      onSelect={() => select(theme)}
                      onEdit={() => setDraft({ ...theme, colors: { ...theme.colors } })}
                      onFix={() => {
                        countFeature("theme.fix");
                        setDraft({ ...theme, colors: { ...theme.colors } });
                      }}
                      onDuplicate={() =>
                        startFrom(theme, t("theme.copyName", { name: themeName(theme, t) }))
                      }
                      onDelete={() => void remove(theme.id)}
                      onExport={() => void exportThemeToFile(theme)}
                      onCopyCode={() => void copyThemeCode(theme)}
                      onPublish={() => setPendingPublish(theme)}
                    />
                  );
                })}
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-1.5">
                <div className="flex shrink-0 items-center">
                  <Button
                    variant="outline"
                    size="sm"
                    className="rounded-r-none border-r-0"
                    onClick={() => startFrom(active, t("theme.newName"))}
                  >
                    <Plus />
                    {t("theme.transfer.add")}
                  </Button>
                  <DropdownMenu>
                    <Hint content={t("home.newMenu")}>
                      <DropdownMenuTrigger asChild>
                        <Button
                          variant="outline"
                          size="icon-sm"
                          className="rounded-l-none"
                          aria-label={t("home.newMenu")}
                        >
                          <ChevronDown />
                        </Button>
                      </DropdownMenuTrigger>
                    </Hint>
                    <DropdownMenuContent align="start" className="min-w-44">
                      <DropdownMenuItem onSelect={() => startFrom(active, t("theme.newName"))}>
                        <Plus />
                        <span>{t("theme.addMenu.new")}</span>
                      </DropdownMenuItem>
                      <DropdownMenuItem onSelect={() => void importThemeFromFile()}>
                        <FolderOpen />
                        <span>{t("theme.addMenu.file")}</span>
                      </DropdownMenuItem>
                      <DropdownMenuItem onSelect={() => setCodeOpen(true)}>
                        <ClipboardPaste />
                        <span>{t("theme.addMenu.code")}</span>
                      </DropdownMenuItem>
                      <DropdownMenuItem onSelect={() => navigate(GALLERY_ROUTE)}>
                        <Images />
                        <span>{t("theme.addMenu.gallery")}</span>
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
                <HelpHint content={t("theme.transfer.dropHint")} />
              </div>
            </SettingRow>
          )}

          {visible("accent") && (
            <SettingRow
              entry="accent"
              title={t("settings.interface.accent")}
              query={query}
              changed={isChanged("accent")}
              onReset={() => reset("accent")}
              control={
                <div
                  role="radiogroup"
                  aria-label={t("settings.interface.accent")}
                  onKeyDown={(event) =>
                    onRadioKeyDown(event, accentOptions, accentChoice, chooseAccent)
                  }
                  className="flex items-center gap-1.5"
                >
                  {accentOptions.map((option, index) => {
                    const isActive = option === accentChoice;
                    const swatch =
                      option === "theme"
                        ? themePalette(active, accent)
                        : themePalette(neutralTheme, ACCENTS[option].primary);
                    const label =
                      option === "theme"
                        ? t("theme.accentFromTheme")
                        : t(`settings.interface.accents.${option}`);
                    const mark =
                      option !== "theme" && swatch.primary === ACCENTS[option].primary
                        ? ACCENTS[option].foreground
                        : swatch.primaryText;
                    return (
                      <Hint key={option} content={label}>
                        <button
                          type="button"
                          role="radio"
                          aria-checked={isActive}
                          tabIndex={index === accentFocus ? 0 : -1}
                          aria-label={label}
                          onClick={() => chooseAccent(option)}
                          style={{ backgroundColor: swatch.primary }}
                          className={cn(
                            "flex size-7 items-center justify-center rounded-full ring-offset-2 ring-offset-surface-2 transition-shadow hover:ring-2 hover:ring-border aria-checked:ring-2 aria-checked:ring-foreground/70 focus-visible:ring-2 focus-visible:ring-foreground focus-visible:outline-none",
                            option === "theme" && "mr-1.5",
                          )}
                        >
                          {isActive && <Check className="size-3.5" style={{ color: mark }} />}
                        </button>
                      </Hint>
                    );
                  })}
                </div>
              }
            />
          )}
        </SettingsGroup>
      )}

      {isCodeOpen && <ThemeCodeDialog onClose={() => setCodeOpen(false)} />}

      {pendingPublish && (
        <Confirmation
          title={t("theme.gallery.publishTitle", { name: pendingPublish.name })}
          onClose={() => setPendingPublish(null)}
          content={[
            { text: t("theme.gallery.publishBody") },
            ...(pendingPublish.backdrop ? [{ text: t("theme.gallery.publishPicture") }] : []),
          ]}
          buttons={[
            {
              text: t("common.cancel"),
              color: "secondary",
              onClick: () => setPendingPublish(null),
            },
            {
              text: t("theme.gallery.publishAction"),
              onClick: async () => {
                await publishTheme(pendingPublish);
                setPendingPublish(null);
              },
            },
          ]}
        />
      )}

      {isLeaving && draft && (
        <Confirmation
          title={t("versions.notSavedAsk")}
          onClose={keepEditing}
          reversible={false}
          content={[
            {
              text: t("theme.unsavedHint", { name: draft.name.trim() || t("theme.newName") }),
              color: "warning",
            },
          ]}
          buttons={[
            {
              text: t("versions.willReturn"),
              color: "secondary",
              onClick: keepEditing,
            },
            {
              text: t("versions.discardChanges"),
              color: "danger",
              onClick: discardDraft,
            },
          ]}
        />
      )}
    </div>
  );
}
