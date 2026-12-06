import { useTranslation } from "react-i18next";
import { useAtomValue } from "jotai";
import { ArrowUpRight, Loader2 } from "@/components/icons";
import type { ILauncherReleaseNote } from "@/types/LauncherRelease";
import { Hint } from "@renderer/components/Hint";
import { MilestoneMark } from "@renderer/features/settings/AboutSection";
import {
  openWhatsNew,
  whatsNewLoadingAtom,
} from "@renderer/features/whatsNew/whatsNewStore";
import { countFeature } from "@renderer/features/usage/usage";

export function MilestoneNewsCard({
  release,
}: {
  release: ILauncherReleaseNote;
}) {
  const { t } = useTranslation();
  const isLoading = useAtomValue(whatsNewLoadingAtom);
  const line = release.subtitle || t("news.milestoneHint");

  return (
    <button
      type="button"
      disabled={isLoading}
      onClick={() => {
        countFeature("whatsNew.open");
        void openWhatsNew();
      }}
      className="surface-lit group flex h-14 w-full shrink-0 items-center gap-3 rounded-xl bg-surface-2 px-4 text-left outline-none transition-colors not-disabled:hover:bg-surface-3 focus-visible:ring-3 focus-visible:ring-ring/40"
    >
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="flex min-w-0 items-center gap-2">
          <MilestoneMark />
          <Hint content={release.title} variant="text" truncatedOnly>
            <span className="truncate text-sm font-semibold text-foreground">
              {release.title}
            </span>
          </Hint>
          <span className="shrink-0 text-xs tabular-nums text-faint">
            {release.version}
          </span>
        </span>

        <Hint content={line} variant="text" truncatedOnly>
          <span className="truncate text-xs text-muted-foreground">{line}</span>
        </Hint>
      </span>

      {isLoading ? (
        <Loader2 className="size-4 shrink-0 animate-spin text-muted-foreground" />
      ) : (
        <ArrowUpRight className="size-4 shrink-0 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100" />
      )}
    </button>
  );
}
