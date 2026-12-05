import { useMemo, useState } from "react";
import {
  BadgePlus,
  ChevronRight,
  ExternalLink,
  History,
  MessageCircle,
  Wrench,
} from "@/components/icons";
import { useTranslation } from "react-i18next";
import { ILauncherReleaseNote } from "@/types/LauncherRelease";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Hint } from "@renderer/components/Hint";
import { showFailureToast } from "@renderer/utilities/failures";
import { cn } from "@/lib/utils";
import { formatDay } from "@renderer/utilities/date";
import { openSettingsEntry } from "@renderer/features/settings/settingsFocus";
import { MilestoneBeam } from "./MilestoneBeam";
import { featureLinksFor } from "@renderer/features/whatsNew/featureLinks";
import { FeatureLinkButton } from "@renderer/features/whatsNew/FeatureLinkButton";
import { OWN_PROFILE_ID } from "@renderer/features/profile/loadProfileUser";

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
  const hasRelease = Boolean(release);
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
  const subtitle =
    release?.subtitle ||
    (hasRelease ? t("whatsNew.fallbackSubtitle") : "");

  return (
    <Dialog open={true} onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        aria-describedby={undefined}
        className={cn(
          "grid max-h-[min(38rem,calc(100vh-4rem))] grid-rows-[auto_minmax(0,1fr)_auto] gap-0 overflow-hidden p-0 sm:max-w-xl",
          isMilestone && "ring-0",
        )}
      >
        {isMilestone && <MilestoneBeam />}

        <DialogHeader
          className={cn(
            "relative border-b border-border px-5 py-4 pr-12",
            showCover && "aspect-[2/1] justify-end overflow-hidden",
          )}
        >
          {showCover && (
            <>
              <img
                src={coverUrl}
                alt=""
                aria-hidden
                draggable={false}
                onError={() => setFailedCover(coverUrl)}
                className="absolute inset-0 size-full bg-surface-2 object-cover object-top select-none"
              />
              <span
                aria-hidden
                className="absolute inset-0 bg-gradient-to-t from-popover from-10% via-popover/75 via-35% to-transparent to-65%"
              />
            </>
          )}

          <div className="relative grid gap-1.5">
            <span className="flex min-w-0 items-center gap-2 text-2xs text-faint">
              <BadgePlus className="size-3.5 shrink-0 text-info" />
              <span className="font-mono tracking-[0.09em] tabular-nums">
                v{version}
              </span>
              {publishedLabel && (
                <>
                  <span aria-hidden>·</span>
                  <Hint content={publishedLabel} variant="text" truncatedOnly>
                    <span className="truncate tabular-nums">
                      {publishedLabel}
                    </span>
                  </Hint>
                </>
              )}
              {isMilestone && (
                <span className="flex h-4.5 shrink-0 items-center rounded border border-primary/40 bg-primary-soft-raised px-1.5 text-3xs font-medium tracking-wide text-foreground uppercase">
                  {t("whatsNew.milestone")}
                </span>
              )}
            </span>

            <DialogTitle className="pr-0 text-lg leading-6">
              {title}
            </DialogTitle>

            {subtitle && (
              <p className="text-sm leading-5 text-muted-foreground">
                {subtitle}
              </p>
            )}
          </div>
        </DialogHeader>

        <div className="relative min-h-0">
          <ScrollArea className="h-full">
            <div className="grid gap-4 px-5 py-4 pb-6">
              {highlights.length > 0 && (
                <section className="grid gap-1.5">
                  <h3 className="text-3xs font-semibold tracking-[0.09em] text-faint uppercase">
                    {t("whatsNew.highlights")}
                  </h3>
                  <ul className="grid gap-1 select-text">
                    {highlights.map((item, index) => (
                      <li
                        key={`${item}-${index}`}
                        className="flex gap-2.5 rounded-lg bg-surface-2 px-3 py-2 text-sm leading-5"
                      >
                        <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-info" />
                        <span className="min-w-0 flex-1 break-words">
                          {item}
                        </span>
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
                  <h3 className="flex items-center gap-1.5 text-3xs font-semibold tracking-[0.09em] text-faint uppercase">
                    <Wrench className="size-3" />
                    {t("whatsNew.fixes")}
                  </h3>
                  <ul className="grid gap-1 text-xs leading-4 text-muted-foreground select-text">
                    {fixes.map((item, index) => (
                      <li key={`${item}-${index}`} className="flex gap-2">
                        <span className="mt-1.5 size-1 shrink-0 rounded-full bg-faint" />
                        <span className="min-w-0 break-words">{item}</span>
                      </li>
                    ))}
                  </ul>
                </section>
              )}

              {!hasReleaseContent && (
                <p className="rounded-lg bg-surface-2 px-3 py-2 text-xs leading-4 text-muted-foreground">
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
                  className="flex items-center gap-2 rounded-lg px-3 py-2 text-left text-xs text-muted-foreground transition-colors hover:bg-row-hover hover:text-foreground"
                >
                  <History className="size-3.5 shrink-0 text-faint" />
                  <span className="min-w-0 flex-1">
                    {t("whatsNew.skipped", { count: skipped })}
                  </span>
                  <ChevronRight className="size-3.5 shrink-0 text-faint" />
                </button>
              )}
            </div>
          </ScrollArea>

          <span className="pointer-events-none absolute inset-x-0 bottom-0 h-6 bg-gradient-to-t from-popover to-transparent" />
        </div>

        <DialogFooter className="m-0 items-center border-border px-5 py-3">
          <Button
            variant="ghost"
            onClick={() =>
              void api.shell.openExternal(discordUrl).catch((error) =>
                showFailureToast(t("settings.about.openLinkFailed"), error, {
                  channels: ["shell:openExternal"],
                }),
              )
            }
          >
            <MessageCircle />
            {release?.discordCta || t("whatsNew.discordCta")}
            <ExternalLink className="size-3" />
          </Button>
          <Button onClick={onClose}>{t("common.ok")}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
