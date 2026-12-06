import { useTranslation } from "react-i18next";
import { ChevronRight, Users } from "@/components/icons";
import { Button } from "@/components/ui/button";
import type { TSettings } from "@/types/Settings";
import { ErrorLogActions, ErrorLogView } from "@renderer/components/ErrorLog";
import { countFeature } from "@renderer/features/usage/usage";
import { SettingRow, SettingsGroup, SubViewHeader } from "./SettingsPrimitives";
import { AboutCard, CommunityRows } from "./AboutSection";
import { SystemSection } from "./SystemSection";
import { SupportSection } from "./SupportSection";
import { ReleaseHistory } from "./ReleaseHistory";
import { leaveSubView, openSubView } from "./subView";
import type { SettingsEntryId } from "./catalog";

export function LauncherSection({
  view,
  appVersion,
  totalMemoryMb,
  onShowWhatsNew,
  ...props
}: {
  settings: TSettings;
  commit: (patch: Partial<TSettings>) => void;
  visible: (id: SettingsEntryId) => boolean;
  query: string;
  isChanged: (id: SettingsEntryId) => boolean;
  reset: (id: SettingsEntryId) => void;
  view?: string;
  appVersion: string;
  totalMemoryMb: number;
  onShowWhatsNew?: () => void;
}) {
  const { t } = useTranslation();
  const { visible, query } = props;

  if (view === "errors" && !query) {
    return (
      <div className="flex flex-col">
        <SubViewHeader
          parent={t("settings.sections.launcher")}
          title={t("errorLog.title")}
          onBack={() => leaveSubView("launcher")}
          aside={<ErrorLogActions />}
        />
        <ErrorLogView />
      </div>
    );
  }

  if (view === "history" && !query) {
    return (
      <div className="flex flex-col">
        <SubViewHeader
          parent={t("settings.sections.launcher")}
          title={t("settings.about.historyTitle")}
          onBack={() => leaveSubView("launcher")}
        />
        <ReleaseHistory appVersion={appVersion} />
      </div>
    );
  }

  return (
    <>
      {!query && (
        <AboutCard
          appVersion={appVersion}
          totalMemoryMb={totalMemoryMb}
          onShowWhatsNew={onShowWhatsNew}
        />
      )}

      <SystemSection {...props} />

      <SupportSection {...props} />

      {(visible("links") || visible("releaseHistory")) && (
        <SettingsGroup icon={Users} title={t("settings.about.communityTitle")}>
          {visible("releaseHistory") && (
            <SettingRow
              entry="releaseHistory"
              title={t("settings.about.historyTitle")}
              query={query}
              control={
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    countFeature("settings.releaseHistory");
                    openSubView("launcher", "history");
                  }}
                >
                  {t("settings.about.openLink")}
                  <ChevronRight className="text-faint" />
                </Button>
              }
            />
          )}
          {visible("links") && <CommunityRows query={query} />}
        </SettingsGroup>
      )}
    </>
  );
}
