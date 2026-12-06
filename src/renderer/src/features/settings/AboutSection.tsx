import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useAtomValue } from "jotai";
import { BadgePlus, Heart, Loader2 } from "@/components/icons";
import { FaDiscord } from "react-icons/fa";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { showFailureToast } from "@renderer/utilities/failures";
import { isMilestoneRelease } from "@renderer/features/whatsNew/milestone";
import { useCurrentRelease } from "@renderer/features/whatsNew/useCurrentRelease";
import { whatsNewLoadingAtom } from "@renderer/features/whatsNew/whatsNewStore";
import { SettingRow } from "./SettingsPrimitives";
import {
  AppUpdateButton,
  AppUpdateStatusLine,
} from "@renderer/features/appUpdate/AppUpdateStatus";
import type { AppUpdateCheckResult } from "@/types/AppUpdate";
import { platformName } from "@renderer/utilities/platform";
import { countFeature } from "@renderer/features/usage/usage";
import { useLauncherRuntime } from "@renderer/app/launcherRuntime";

const api = window.api;

const DISCORD_URL = "https://discord.gg/URrKha9hk7";

export function AboutCard({
  appVersion,
  totalMemoryMb,
  onShowWhatsNew,
}: {
  appVersion: string;
  totalMemoryMb: number;
  onShowWhatsNew?: () => void;
}) {
  const { t } = useTranslation();
  const isMilestone = isMilestoneRelease(useCurrentRelease());
  const isWhatsNewLoading = useAtomValue(whatsNewLoadingAtom);
  const isPortable = !!useLauncherRuntime()?.portableRoot;
  const [checkResult, setCheckResult] = useState<AppUpdateCheckResult | null>(
    null,
  );

  return (
    <div className="surface-lit flex shrink-0 items-center gap-3 rounded-xl bg-surface-2 px-4 py-3">
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold text-foreground">Grubie Launcher</p>
        <p className="mt-0.5 flex items-center gap-2 text-xs text-muted-foreground">
          {!appVersion ? (
            <Skeleton className="h-3 w-12" />
          ) : (
            <span className="font-mono">{appVersion}</span>
          )}
          {isMilestone && <MilestoneMark />}
          <span className="text-faint">·</span>
          <span>{platformName(api.platform)}</span>
          {isPortable && (
            <>
              <span className="text-faint">·</span>
              <span>{t("settings.about.portable")}</span>
            </>
          )}
          {totalMemoryMb > 0 && (
            <>
              <span className="text-faint">·</span>
              <span className="tabular-nums">
                {(totalMemoryMb / 1024).toFixed(0)} {t("settings.game.gb")}
              </span>
            </>
          )}
        </p>
        <AppUpdateStatusLine result={checkResult} />
      </div>
      <AppUpdateButton onResult={setCheckResult} />
      <Button
        variant="outline"
        size="sm"
        className="shrink-0"
        disabled={isWhatsNewLoading}
        onClick={() => {
          countFeature("whatsNew.open");
          onShowWhatsNew?.();
        }}
      >
        {isWhatsNewLoading ? (
          <Loader2 className="size-3.5 animate-spin" />
        ) : (
          <BadgePlus className="size-3.5" />
        )}
        {t("settings.about.whatsNew")}
      </Button>
    </div>
  );
}

export function MilestoneMark() {
  const { t } = useTranslation();

  return (
    <span className="flex h-5 shrink-0 items-center rounded-lg bg-info/15 px-1.5 text-xs font-medium text-info">
      {t("whatsNew.milestone")}
    </span>
  );
}

export function CommunityRows({ query }: { query: string }) {
  const { t, i18n } = useTranslation();

  const open = (url: string) => {
    void api.shell.openExternal(url).catch((error) =>
      showFailureToast(t("settings.about.openLinkFailed"), error, {
        channels: ["shell:openExternal"],
      }),
    );
  };

  return (
    <>
      <SettingRow
        entry="links"
        title="Discord"
        query={query}
        control={
          <Button variant="ghost" size="sm" onClick={() => open(DISCORD_URL)}>
            <FaDiscord className="size-3.5" />
            {t("settings.about.openLink")}
          </Button>
        }
      />
      <SettingRow
        entry="links"
        title={t("settings.support")}
        query={query}
        control={
          <Button
            variant="ghost"
            size="sm"
            onClick={() =>
              open(`https://grubielauncher.com/${i18n.language}/donate`)
            }
          >
            <Heart className="size-3.5" />
            {t("settings.about.openLink")}
          </Button>
        }
      />
    </>
  );
}
