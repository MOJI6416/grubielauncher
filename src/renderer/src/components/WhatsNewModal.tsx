import { useMemo, useState } from "react";
import { ChevronRight, DiscordLogo, History } from "@/components/icons";
import { useTranslation } from "react-i18next";
import { ILauncherReleaseNote } from "@/types/LauncherRelease";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { showFailureToast } from "@renderer/utilities/failures";
import { formatDay } from "@renderer/utilities/date";
import { openSettingsEntry } from "@renderer/features/settings/settingsFocus";
import { MilestoneMark } from "@renderer/features/settings/AboutSection";
import { featureLinksFor } from "@renderer/features/whatsNew/featureLinks";
import { FeatureLinkButton } from "@renderer/features/whatsNew/FeatureLinkButton";
import { OWN_PROFILE_ID } from "@renderer/features/profile/loadProfileUser";
import { Grubie } from "@renderer/features/grubie/Grubie";

const api = window.api;
const DEFAULT_DISCORD_URL = "https://discord.gg/URrKha9hk7";

export function WhatsNewModal({
  release,
  version,
  skipped = 0,
  onClose,
}: {
  release: ILauncherReleaseNote | null;
  version: string;
  skipped?: number;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const highlights = release?.highlights ?? [];
  const fixes = release?.fixes ?? [];
  const links = useMemo(
    () => featureLinksFor(highlights, release?.links, OWN_PROFILE_ID),
    [highlights, release?.links],
  );
  const hasReleaseContent = highlights.length > 0 || fixes.length > 0;
  const discordUrl = release?.discordUrl || DEFAULT_DISCORD_URL;
  const isMilestone = release?.isMilestone === true;
  const coverUrl = release?.cover?.url ?? "";
  const [failedCover, setFailedCover] = useState("");
  const showCover = Boolean(coverUrl) && failedCover !== coverUrl;

  const publishedAt = release?.publishedAt
    ? new Date(release.publishedAt)
    : null;
  const publishedLabel =
    publishedAt && !Number.isNaN(publishedAt.getTime())
      ? formatDay(publishedAt)
      : "";

  const title = release?.title || t("whatsNew.fallbackTitle", { version });
  const subtitle = release?.subtitle ?? "";

  return (
    <Dialog open={true} onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        framed
        {...(subtitle ? {} : { "aria-describedby": undefined })}
        className="max-h-[min(38rem,calc(100%-2rem))] sm:max-w-xl"
      >
        <DialogHeader>
          <span className="flex min-w-0 items-center gap-2 text-xs text-faint">
            <span className="shrink-0 font-mono">{version}</span>
            {publishedLabel && (
              <span className="shrink-0 tabular-nums">{publishedLabel}</span>
            )}
            {isMilestone && <MilestoneMark />}
          </span>
          <DialogTitle>{title}</DialogTitle>
          {subtitle && <DialogDescription>{subtitle}</DialogDescription>}
        </DialogHeader>

        <DialogBody className="grid gap-4">
          {showCover && (
            <img
              src={coverUrl}
              alt=""
              aria-hidden
              draggable={false}
              onError={() => setFailedCover(coverUrl)}
              className="aspect-[2/1] w-full rounded-lg bg-surface-3 object-cover object-top select-none"
            />
          )}

          {highlights.length > 0 && (
            <section className="grid gap-1.5">
              <h3 className="text-xs font-medium text-muted-foreground">
                {t("whatsNew.highlights")}
              </h3>
              <ul className="grid gap-1 select-text">
                {highlights.map((item, index) => (
                  <li
                    key={`${item}-${index}`}
                    className="flex gap-2.5 rounded-lg bg-surface-2 px-3 py-2 text-sm leading-5"
                  >
                    <span className="mt-2 size-1.5 shrink-0 rounded-full bg-info" />
                    <span className="min-w-0 flex-1 break-words">{item}</span>
                    <FeatureLinkButton
                      link={links[index]}
                      onBeforeOpen={onClose}
                    />
                  </li>
                ))}
              </ul>
            </section>
          )}

          {fixes.length > 0 && (
            <section className="grid gap-1.5">
              <h3 className="text-xs font-medium text-muted-foreground">
                {t("whatsNew.fixes")}
              </h3>
              <ul className="grid gap-1 select-text">
                {fixes.map((item, index) => (
                  <li
                    key={`${item}-${index}`}
                    className="flex gap-2 text-body leading-5 text-muted-foreground"
                  >
                    <span className="mt-2 size-1 shrink-0 rounded-full bg-faint" />
                    <span className="min-w-0 break-words">{item}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {!hasReleaseContent && (
            <p className="text-body text-muted-foreground">
              {t("whatsNew.offlineDescription")}
            </p>
          )}

          {skipped > 0 && (
            <button
              type="button"
              onClick={() => {
                onClose();
                openSettingsEntry("releaseHistory");
              }}
              className="flex h-9 items-center gap-2 rounded-lg px-3 text-left text-xs text-muted-foreground transition-colors hover:bg-row-hover hover:text-foreground"
            >
              <History className="size-3.5 shrink-0 text-faint" />
              <span className="min-w-0 flex-1">
                {t("whatsNew.skipped", { count: skipped })}
              </span>
              <ChevronRight className="size-3.5 shrink-0 text-faint" />
            </button>
          )}
        </DialogBody>

        <DialogFooter className="relative">
          <Grubie
            size={1}
            greeting={isMilestone ? "trophy" : "cheer"}
            className="absolute bottom-3 left-5"
          />
          <Button
            variant="outline"
            onClick={() =>
              void api.shell.openExternal(discordUrl).catch((error) =>
                showFailureToast(t("settings.about.openLinkFailed"), error, {
                  channels: ["shell:openExternal"],
                }),
              )
            }
          >
            <DiscordLogo />
            {release?.discordCta || t("whatsNew.discordCta")}
          </Button>
          <Button onClick={onClose}>{t("common.ok")}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
