import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  CircleAlert,
  CloudOff,
  Loader2,
  Newspaper,
  RefreshCcw,
  Undo2,
} from "@/components/icons";
import { Button } from "@/components/ui/button";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@/components/ui/empty";
import { Hint } from "@renderer/components/Hint";
import { formatRelative } from "@renderer/utilities/date";
import { useLoadOnScroll } from "@renderer/utilities/useLoadOnScroll";
import { NewsCard } from "@renderer/features/news/feed";
import {
  GridCard,
  HeroCard,
  ListCard,
  SponsoredCard,
} from "@renderer/features/news/NewsCards";
import { MilestoneNewsCard } from "@renderer/features/news/MilestoneNewsCard";
import { NewsBodySkeleton } from "@renderer/features/news/NewsFeedSkeleton";
import { useNewsFeed } from "@renderer/features/news/useNewsFeed";
import { showMilestoneInFeed } from "@renderer/features/whatsNew/milestone";
import { useCurrentRelease } from "@renderer/features/whatsNew/useCurrentRelease";
import { SegmentedControl } from "@renderer/components/SegmentedControl";
import { PageHeader } from "@renderer/components/layout/PageHeader";
import { GrubieMedia } from "@renderer/features/grubie/GrubieMedia";

export function NewsScreen() {
  const { t } = useTranslation();
  const {
    isNetwork,
    cards,
    sources,
    source,
    setSource,
    hero,
    secondary,
    rest,
    sponsoredAd,
    hiddenSponsoredAdIds,
    lastSeen,
    unread,
    updatedAt,
    canLoadMore,
    isLoading,
    isLoadingMore,
    loadMoreFailed,
    autoLoadStalled,
    hasError,
    partialError,
    refresh,
    loadMore,
    hideSponsoredAd,
    restoreHiddenSponsoredAds,
  } = useNewsFeed();

  const currentRelease = useCurrentRelease();
  const [failedImages, setFailedImages] = useState<Set<string>>(new Set());

  const setFeedScroller = useLoadOnScroll(
    canLoadMore && !isLoadingMore && !loadMoreFailed && !autoLoadStalled,
    () => void loadMore(),
    cards.length,
  );

  const markImageFailed = useCallback((url?: string) => {
    if (!url) return;
    setFailedImages((prev) => {
      if (prev.has(url)) return prev;
      const next = new Set(prev);
      next.add(url);
      return next;
    });
  }, []);

  const showSource = sources.length > 1;
  const cardProps = (card: NewsCard) => ({
    card,
    showSource,
    isNew: lastSeen > 0 && card.time > lastSeen,
    failed: failedImages.has(card.item.image),
    onFailed: () => markImageFailed(card.item.image),
  });

  const body = !isNetwork ? (
    <Empty className="surface-lit h-full rounded-xl bg-surface-2">
      <EmptyHeader>
        <GrubieMedia icon={CloudOff} mood="offline" />
        <EmptyTitle>{t("news.offlineTitle")}</EmptyTitle>
        <EmptyDescription>{t("news.offlineHint")}</EmptyDescription>
      </EmptyHeader>
    </Empty>
  ) : isLoading && !cards.length ? (
    <NewsBodySkeleton />
  ) : !cards.length ? (
    <Empty className="surface-lit h-full rounded-xl bg-surface-2">
      <EmptyHeader>
        <GrubieMedia icon={Newspaper} mood={hasError ? "offline" : "mail"} />
        <EmptyTitle>
          {hasError ? t("news.loadFailed") : t("news.empty")}
        </EmptyTitle>
        <EmptyDescription>
          {hasError ? t("news.loadFailedSource") : t("news.emptyHint")}
        </EmptyDescription>
      </EmptyHeader>
      {hasError && (
        <Button variant="outline" onClick={() => void refresh()}>
          <RefreshCcw />
          {t("news.retry")}
        </Button>
      )}
    </Empty>
  ) : (
    <div ref={setFeedScroller} className="min-h-0 flex-1 overflow-y-auto pr-1">
      <div className="grid grid-cols-12 gap-3">
        {hero && (
          <div className="col-span-7 h-[15rem]">
            <HeroCard {...cardProps(hero)} />
          </div>
        )}

        <div className="col-span-5 flex flex-col gap-3">
          {secondary.map((card) => (
            <ListCard key={card.key} {...cardProps(card)} />
          ))}

          {sponsoredAd && (
            <SponsoredCard
              ad={sponsoredAd}
              failed={failedImages.has(sponsoredAd.image)}
              onFailed={() => markImageFailed(sponsoredAd.image)}
              onHide={() => hideSponsoredAd(sponsoredAd)}
            />
          )}
        </div>
      </div>

      {rest.length > 0 && (
        <div className="mt-3 grid grid-cols-4 gap-3">
          {rest.map((card) => (
            <GridCard key={card.key} {...cardProps(card)} />
          ))}
        </div>
      )}

      {canLoadMore && autoLoadStalled && !isLoadingMore && !loadMoreFailed && (
        <div className="mt-3 flex h-9 items-center justify-center">
          <Button size="xs" variant="ghost" onClick={() => void loadMore()}>
            <RefreshCcw />
            {t("news.loadEarlier")}
          </Button>
        </div>
      )}
      {canLoadMore && (isLoadingMore || loadMoreFailed) && (
        <div className="mt-3 flex h-9 items-center justify-center gap-2 text-xs text-muted-foreground">
          {isLoadingMore ? (
            <Loader2 className="size-4 animate-spin" />
          ) : (
            <>
              <CircleAlert className="size-3.5 shrink-0 text-warning" />
              <Hint
                content={t("news.loadMoreFailed")}
                variant="text"
                truncatedOnly
              >
                <span className="min-w-0 truncate">
                  {t("news.loadMoreFailed")}
                </span>
              </Hint>
              <Button
                size="xs"
                variant="ghost"
                className="shrink-0"
                onClick={() => void loadMore()}
              >
                <RefreshCcw />
                {t("common.retry")}
              </Button>
            </>
          )}
        </div>
      )}
    </div>
  );

  const updatedLabel =
    updatedAt > 0
      ? t("news.updated", { value: formatRelative(new Date(updatedAt)) })
      : "";

  return (
    <section className="flex h-full min-h-0 flex-col gap-3 overflow-hidden">
      <PageHeader
        title={t("news.title")}
        meta={
          <>
            {unread > 0 && (
              <span className="flex h-5 shrink-0 items-center rounded-md bg-info/15 px-1.5 text-xs font-medium text-info">
                {t("news.unread", { count: unread })}
              </span>
            )}
            {partialError ? (
              <Hint content={t("news.loadFailedSource")}>
                <span className="flex min-w-0 items-center gap-1 text-xs text-warning">
                  <CircleAlert className="size-3.5 shrink-0" />
                  <span className="min-w-0 truncate">
                    {t("news.partialFailed")}
                  </span>
                </span>
              </Hint>
            ) : (
              updatedLabel && (
                <Hint content={updatedLabel} variant="text" truncatedOnly>
                  <span className="min-w-0 truncate text-xs text-faint">
                    {updatedLabel}
                  </span>
                </Hint>
              )
            )}
          </>
        }
        actions={
          <>
            {showSource && (
              <SegmentedControl
                value={source}
                ariaLabel={t("news.sourceFilter")}
                options={(["all", ...sources] as const).map((value) => ({
                  value,
                  label:
                    value === "all"
                      ? t("news.sources.all")
                      : t(`news.sources.${value}`),
                }))}
                onChange={setSource}
              />
            )}

            {hiddenSponsoredAdIds.length > 0 && (
              <Hint content={t("app.restoreHiddenAds")}>
                <Button
                  size="icon"
                  variant="outline"
                  disabled={isLoading}
                  onClick={restoreHiddenSponsoredAds}
                  aria-label={t("app.restoreHiddenAds")}
                >
                  <Undo2 className="size-4" />
                </Button>
              </Hint>
            )}

            <Hint content={t("news.refresh")}>
              <Button
                size="icon"
                variant="outline"
                disabled={isLoading || !isNetwork}
                onClick={() => void refresh()}
                aria-label={t("news.refresh")}
              >
                {isLoading ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <RefreshCcw className="size-4" />
                )}
              </Button>
            </Hint>
          </>
        }
      />

      {currentRelease && showMilestoneInFeed(currentRelease) && (
        <MilestoneNewsCard release={currentRelease} />
      )}

      {body}
    </section>
  );
}
