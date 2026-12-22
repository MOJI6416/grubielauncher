import { useAtomValue } from "jotai";
import { useCallback, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Check, Download, Loader2 } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { findTheme, type ThemeDefinition } from "@/shared/themes";
import type { GalleryTheme } from "@/shared/themeGallery";
import { Hint } from "@renderer/components/Hint";
import { AuthorLink } from "@renderer/features/profile/AuthorLink";
import { settingsAtom } from "@renderer/stores/atoms";
import { formatCompactNumber } from "@renderer/utilities/numbers";
import { ThemeTraits } from "./ThemeCard";
import { ThemeMiniature } from "./ThemeMiniature";
import { installGalleryTheme } from "./gallery";
import { userThemesAtom } from "./themesStore";

export type GalleryCardState = "new" | "installed" | "active";

export function useGalleryInstall() {
  const userThemes = useAtomValue(userThemesAtom);
  const { themeId } = useAtomValue(settingsAtom);
  const activeId = findTheme(themeId, userThemes).id;
  const [installing, setInstalling] = useState<ReadonlySet<string>>(new Set());

  const install = useCallback(async (item: GalleryTheme) => {
    setInstalling((current) => new Set(current).add(item.id));
    await installGalleryTheme(item);
    setInstalling((current) => {
      const next = new Set(current);
      next.delete(item.id);
      return next;
    });
  }, []);

  const stateOf = (item: GalleryTheme): GalleryCardState => {
    const local = userThemes.find((theme) => theme.galleryId === item.id);
    if (!local) return "new";
    return local.id === activeId ? "active" : "installed";
  };

  return { installing, install, stateOf };
}

export function asDefinition(item: GalleryTheme): ThemeDefinition {
  return {
    id: item.id,
    name: item.name,
    mode: item.mode,
    colors: item.colors,
    backdrop: item.backdrop
      ? {
          path: "",
          dim: item.backdrop.dim,
          blur: item.backdrop.blur,
          panelOpacity: item.backdrop.panelOpacity,
          fit: item.backdrop.fit,
          focusX: item.backdrop.focusX,
          focusY: item.backdrop.focusY,
        }
      : null,
  };
}

export function GalleryCard({
  item,
  accent,
  state,
  installing,
  showAuthor = true,
  footer,
  onInstall,
}: {
  item: GalleryTheme;
  accent: string;
  state: GalleryCardState;
  installing: boolean;
  showAuthor?: boolean;
  footer?: ReactNode;
  onInstall: () => void;
}) {
  const { t } = useTranslation();

  return (
    <div
      className={cn(
        "surface-lit flex flex-col gap-2 rounded-xl p-1.5",
        state === "active" ? "bg-row-selected" : "bg-surface-3/60",
      )}
    >
      <ThemeMiniature
        theme={asDefinition(item)}
        accent={accent}
        imageUrl={item.backdrop?.thumbUrl}
        className="rounded-lg ring-1 ring-border/60"
      />
      <div className="min-w-0 px-1">
        <Hint content={item.name} variant="text" truncatedOnly>
          <div className="truncate text-sm font-medium text-foreground">
            {item.name || t("theme.gallery.untitled")}
          </div>
        </Hint>
        <div className="flex items-center gap-1.5 text-xs text-faint">
          {!showAuthor ? null : item.authorId && item.authorName ? (
            <AuthorLink
              author={{
                id: item.authorId,
                nickname: item.authorName,
                publicProfile: item.authorPublicProfile,
              }}
              headClassName="rounded-[3px]"
            />
          ) : (
            <Hint content={item.authorName ?? ""} variant="text" truncatedOnly>
              <span className="truncate">
                {item.authorName ?? t("theme.gallery.unknownAuthor")}
              </span>
            </Hint>
          )}
          <span className="inline-flex shrink-0 items-center gap-0.5 tabular-nums">
            <Download className="size-3" />
            {formatCompactNumber(item.downloads) ?? "0"}
          </span>
          <ThemeTraits theme={item} />
        </div>
      </div>
      {footer ?? (
        <Button
          variant="secondary"
          size="sm"
          disabled={installing || state === "active"}
          aria-busy={installing || undefined}
          onClick={onInstall}
        >
          {installing ? (
            <>
              <Loader2 className="animate-spin" />
              {t("theme.gallery.installing")}
            </>
          ) : state === "active" ? (
            <>
              <Check />
              {t("theme.gallery.active")}
            </>
          ) : state === "installed" ? (
            t("theme.gallery.apply")
          ) : (
            <>
              <Download />
              {t("theme.gallery.install")}
            </>
          )}
        </Button>
      )}
    </div>
  );
}

export function GalleryCardSkeleton() {
  return (
    <div className="surface-lit flex flex-col gap-2 rounded-xl bg-surface-3/60 p-1.5">
      <Skeleton className="aspect-video w-full rounded-lg" />
      <div className="flex flex-col gap-1.5 px-1 py-0.5">
        <Skeleton className="h-3 w-3/5 rounded" />
        <Skeleton className="h-2.5 w-2/5 rounded" />
      </div>
      <Skeleton className="h-8 w-full rounded-lg" />
    </div>
  );
}
