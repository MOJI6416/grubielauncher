import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ChevronDown } from "@/components/icons";
import type { ILauncherReleaseNote } from "@/types/LauncherRelease";
import { Skeleton } from "@/components/ui/skeleton";
import { Collapse } from "@/components/ui/collapse";
import { cn } from "@/lib/utils";
import { Hint } from "@renderer/components/Hint";
import { MilestoneMark } from "./AboutSection";
import { useReleaseHistory } from "@renderer/features/whatsNew/useReleaseHistory";
import { formatDay } from "@renderer/utilities/date";
import { SettingsGroup } from "./SettingsPrimitives";
import { parseFeatureLink } from "@renderer/features/whatsNew/featureLinks";
import { FeatureLinkButton } from "@renderer/features/whatsNew/FeatureLinkButton";
import { OWN_PROFILE_ID } from "@renderer/features/profile/loadProfileUser";

export function ReleaseHistory({ appVersion }: { appVersion: string }) {
  const { t } = useTranslation();
  const { releases, isLoading, isUnavailable } = useReleaseHistory(true);
  const [openVersion, setOpenVersion] = useState("");

  return (
    <SettingsGroup entry="releaseHistory">
      {isLoading ? (
        <HistorySkeleton />
      ) : isUnavailable ? (
        <p className="px-4 py-3 text-xs text-muted-foreground">
          {t("settings.about.historyUnavailable")}
        </p>
      ) : (
        releases.map((release) => (
          <ReleaseRow
            key={release.version}
            release={release}
            isCurrent={release.version === appVersion}
            isOpen={openVersion === release.version}
            onToggle={() =>
              setOpenVersion((current) =>
                current === release.version ? "" : release.version,
              )
            }
          />
        ))
      )}
    </SettingsGroup>
  );
}

function ReleaseRow({
  release,
  isCurrent,
  isOpen,
  onToggle,
}: {
  release: ILauncherReleaseNote;
  isCurrent: boolean;
  isOpen: boolean;
  onToggle: () => void;
}) {
  const { t } = useTranslation();
  const published = release.publishedAt ? new Date(release.publishedAt) : null;
  const day = published ? formatDay(published) : "";
  const coverUrl = release.cover?.url ?? "";
  const [failedCover, setFailedCover] = useState("");

  return (
    <div>
      <button
        type="button"
        aria-expanded={isOpen}
        onClick={onToggle}
        className="flex h-11 w-full items-center gap-2.5 px-4 text-left outline-none transition-colors hover:bg-row-hover focus-visible:bg-row-hover"
      >
        <span className="min-w-12 shrink-0 font-mono text-sm whitespace-nowrap text-foreground">
          {release.version}
        </span>

        {release.isMilestone && <MilestoneMark />}

        {isCurrent && (
          <span className="flex h-5 shrink-0 items-center rounded-lg bg-success/15 px-1.5 text-xs font-medium text-success">
            {t("settings.about.historyCurrent")}
          </span>
        )}

        <Hint
          content={release.subtitle || release.title}
          variant="text"
          truncatedOnly
        >
          <span className="min-w-0 flex-1 truncate text-sm text-muted-foreground">
            {release.subtitle || release.title}
          </span>
        </Hint>

        {day && (
          <span className="shrink-0 text-xs whitespace-nowrap tabular-nums text-faint">
            {day}
          </span>
        )}

        <ChevronDown
          className={cn(
            "size-3.5 shrink-0 text-faint transition-transform",
            isOpen && "rotate-180",
          )}
        />
      </button>

      <Collapse show={isOpen}>
        <div className="grid gap-3 px-4 pb-3">
          {coverUrl && failedCover !== coverUrl && (
            <img
              src={coverUrl}
              alt=""
              aria-hidden
              loading="lazy"
              draggable={false}
              onError={() => setFailedCover(coverUrl)}
              className="aspect-[2/1] w-full max-w-sm rounded-lg bg-surface-3 object-cover object-top select-none"
            />
          )}

          {release.highlights.length > 0 && (
            <section className="grid gap-1">
              <h4 className="text-xs font-medium text-muted-foreground">
                {t("whatsNew.highlights")}
              </h4>
              <ul className="grid gap-1 select-text">
                {release.highlights.map((item, index) => (
                  <li
                    key={`${item}-${index}`}
                    className="flex gap-2 text-body leading-5"
                  >
                    <span className="mt-2 size-1 shrink-0 rounded-full bg-info" />
                    <span className="min-w-0 flex-1 break-words">{item}</span>
                    <FeatureLinkButton
                      link={parseFeatureLink(
                        release.links?.[index] ?? null,
                        OWN_PROFILE_ID,
                      )}
                    />
                  </li>
                ))}
              </ul>
            </section>
          )}

          {release.fixes.length > 0 && (
            <section className="grid gap-1">
              <h4 className="text-xs font-medium text-muted-foreground">
                {t("whatsNew.fixes")}
              </h4>
              <ul className="grid gap-1 select-text">
                {release.fixes.map((item, index) => (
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

          {release.highlights.length === 0 && release.fixes.length === 0 && (
            <p className="text-xs text-muted-foreground">
              {t("settings.about.historyNoDetails")}
            </p>
          )}
        </div>
      </Collapse>
    </div>
  );
}

function HistorySkeleton() {
  return (
    <div aria-busy className="divide-y divide-border">
      {[0, 1, 2, 3].map((row) => (
        <div key={row} className="flex h-11 items-center gap-2.5 px-4">
          <Skeleton className="h-3 w-10 shrink-0 rounded" />
          <Skeleton className="h-3 min-w-0 flex-1 rounded" />
          <Skeleton className="h-3 w-14 shrink-0 rounded" />
        </div>
      ))}
    </div>
  );
}
