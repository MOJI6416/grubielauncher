import { useAtomValue } from "jotai";
import { useTranslation } from "react-i18next";
import type { TSettings } from "@/types/Settings";
import { themeDraftAtom } from "@renderer/features/theme/themesStore";
import { SubViewHeader } from "./SettingsPrimitives";
import { leaveSubView } from "./subView";
import { InterfaceSection, ShortcutsView } from "./InterfaceSection";
import { ThemeSection } from "./ThemeSection";
import { LayoutSection } from "./LayoutSection";
import type { SettingsEntryId } from "./catalog";

export function AppearanceSection(props: {
  settings: TSettings;
  commit: (patch: Partial<TSettings>) => void;
  visible: (id: SettingsEntryId) => boolean;
  query: string;
  isChanged: (id: SettingsEntryId) => boolean;
  reset: (id: SettingsEntryId) => void;
  view?: string;
}) {
  const { t } = useTranslation();
  const draft = useAtomValue(themeDraftAtom);
  const { view, query } = props;

  if (view === "shortcuts" && !query) {
    return (
      <div className="flex flex-col">
        <SubViewHeader
          parent={t("settings.sections.appearance")}
          title={t("settings.index.shortcuts.title")}
          onBack={() => leaveSubView("appearance")}
        />
        <ShortcutsView settings={props.settings} />
      </div>
    );
  }

  const isThemeView = !!draft || (view === "gallery" && !query);

  return (
    <div className="flex flex-col gap-4">
      <ThemeSection {...props} view={view} />
      {!isThemeView && <InterfaceSection {...props} />}
      {!isThemeView && <LayoutSection {...props} />}
    </div>
  );
}
