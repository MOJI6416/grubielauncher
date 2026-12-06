import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { ArrowUpRight, Newspaper, X } from "@/components/icons";
import { ISponsoredNewsAd } from "@/types/News";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { Hint } from "@renderer/components/Hint";
import { BrandMark } from "@renderer/shell/BrandMark";
import { MilestoneMark } from "@renderer/features/settings/AboutSection";
import { openReleaseNote } from "@renderer/features/whatsNew/whatsNewStore";
import { formatDate, formatRelative } from "@renderer/utilities/date";
import { NewsCard } from "./feed";
import { ignoreFailure } from "@renderer/utilities/ignoreFailure";
import { countFeature } from "@renderer/features/usage/usage";

const api = window.api;

const CARD =
  "surface-lit group relative flex min-w-0 overflow-hidden rounded-xl bg-surface-2 text-left outline-none transition-colors hover:bg-surface-3 focus-visible:ring-3 focus-visible:ring-ring/40";

export type NewsCardProps = {
  card: NewsCard;
  isNew: boolean;
  showSource: boolean;
  failed: boolean;
  onFailed: () => void;
};

function openLink(url: string) {
  void api.shell.openExternal(url).catch(ignoreFailure);
}

function openCard(card: NewsCard) {
  countFeature("news.open");
  if (card.release) {
    openReleaseNote(card.release);
    return;
  }

  openLink(card.item.url);
}

function Chip({
  children,
  tone = "neutral",
}: {
  children: ReactNode;
  tone?: "neutral" | "info";
}) {
  return (
    <span
      className={cn(
        "flex h-5 min-w-0 shrink-0 items-center gap-1 rounded-md px-1.5 text-xs font-medium",
        tone === "info"
          ? "bg-info/15 text-info"
          : "bg-surface-3 text-muted-foreground",
      )}
    >
      {children}
    </span>
  );
}

function SourceChip({ card }: { card: NewsCard }) {
  const { t } = useTranslation();
  const label =
    card.source === "other"
      ? card.host || t("news.sources.other")
      : t(`news.sources.${card.source}`);

  return <Chip>{label}</Chip>;
}

function KindChip({ card }: { card: NewsCard }) {
  const { t } = useTranslation();
  if (card.kind === "article") return null;

  return (
    <Chip>
      <Hint content={t(`news.kinds.${card.kind}`)} variant="text" truncatedOnly>
        <span className="truncate">{t(`news.kinds.${card.kind}`)}</span>
      </Hint>
      {card.version && (
        <span className="shrink-0 font-normal tabular-nums text-faint">
          {card.version}
        </span>
      )}
    </Chip>
  );
}

function Chips({
  card,
  isNew,
  showSource,
}: {
  card: NewsCard;
  isNew: boolean;
  showSource: boolean;
}) {
  const { t } = useTranslation();

  return (
    <span className="flex min-w-0 items-center gap-1.5">
      {showSource && <SourceChip card={card} />}
      {card.release?.isMilestone && <MilestoneMark />}
      <KindChip card={card} />
      {isNew && <Chip tone="info">{t("news.new")}</Chip>}
    </span>
  );
}

function Meta({
  card,
  className,
  withSummary,
}: {
  card: NewsCard;
  className?: string;
  withSummary?: boolean;
}) {
  const { t } = useTranslation();
  const date = card.time ? new Date(card.time) : null;

  return (
    <span
      className={cn(
        "flex min-w-0 items-center gap-1.5 text-xs text-faint",
        className,
      )}
    >
      {card.item.author && (
        <>
          <Hint content={card.item.author} variant="text" truncatedOnly>
            <span className="shrink-0 truncate">{card.item.author}</span>
          </Hint>
          <span aria-hidden>·</span>
        </>
      )}
      {date ? (
        <Hint content={formatDate(date)} variant="text">
          <span className="shrink-0 whitespace-nowrap">
            {formatRelative(date)}
          </span>
        </Hint>
      ) : (
        <span className="shrink-0">{t("news.noDate")}</span>
      )}
      {withSummary && card.summary && (
        <>
          <span aria-hidden>·</span>
          <Hint content={card.summary} variant="text" truncatedOnly>
            <span className="min-w-0 flex-1 truncate">{card.summary}</span>
          </Hint>
        </>
      )}
    </span>
  );
}

function Cover({
  card,
  failed,
  onFailed,
  className,
  large = false,
}: {
  card: NewsCard;
  failed: boolean;
  onFailed: () => void;
  className?: string;
  large?: boolean;
}) {
  if (card.release && (!card.item.image || failed)) {
    return (
      <span
        className={cn(
          "flex flex-col items-center justify-center gap-1.5 bg-surface-3",
          className,
        )}
      >
        <BrandMark
          className={cn(
            "shrink-0 text-muted-foreground",
            large ? "size-12" : "size-7",
          )}
        />
        <span className="text-xs tabular-nums text-faint">
          {card.release.version}
        </span>
      </span>
    );
  }

  if (!card.item.image || failed) {
    return (
      <span
        className={cn("flex items-center justify-center bg-surface-3", className)}
      >
        <Newspaper className="size-5 text-faint" />
      </span>
    );
  }

  return (
    <img
      src={card.item.image}
      alt={card.item.imageAltText || card.item.title}
      loading="lazy"
      draggable={false}
      onError={onFailed}
      className={cn(
        "object-cover select-none",
        card.release && "object-top",
        className,
      )}
    />
  );
}

export function HeroCard({
  card,
  isNew,
  showSource,
  failed,
  onFailed,
}: NewsCardProps) {
  return (
    <button
      type="button"
      onClick={() => openCard(card)}
      className={cn(CARD, "h-full w-full flex-col")}
    >
      <Cover
        card={card}
        failed={failed}
        onFailed={onFailed}
        large
        className="min-h-0 w-full flex-1"
      />

      <span className="absolute top-3 right-3 flex size-7 items-center justify-center rounded-lg bg-surface-2 text-foreground opacity-0 transition-opacity group-hover:opacity-100">
        <ArrowUpRight className="size-4" />
      </span>

      <span className="flex min-w-0 shrink-0 flex-col gap-1.5 p-3">
        <Chips card={card} isNew={isNew} showSource={showSource} />

        <Hint content={card.item.title} variant="text" truncatedOnly>
          <span className="truncate text-base font-semibold text-foreground">
            {card.item.title}
          </span>
        </Hint>

        <Meta card={card} withSummary />
      </span>
    </button>
  );
}

export function ListCard({
  card,
  isNew,
  showSource,
  failed,
  onFailed,
}: NewsCardProps) {
  return (
    <button
      type="button"
      onClick={() => openCard(card)}
      className={cn(CARD, "h-[4.5rem] w-full items-stretch gap-3 p-1.5")}
    >
      <Cover
        card={card}
        failed={failed}
        onFailed={onFailed}
        className="h-full w-[5.5rem] shrink-0 overflow-hidden rounded-lg"
      />

      <span className="flex min-w-0 flex-1 flex-col justify-center gap-1 pr-1">
        <Chips card={card} isNew={isNew} showSource={showSource} />
        <Hint content={card.item.title} variant="text" truncatedOnly>
          <span className="truncate text-sm font-medium text-foreground">
            {card.item.title}
          </span>
        </Hint>
        <Meta card={card} withSummary />
      </span>
    </button>
  );
}

export function GridCard({
  card,
  isNew,
  showSource,
  failed,
  onFailed,
}: NewsCardProps) {
  return (
    <button
      type="button"
      onClick={() => openCard(card)}
      className={cn(CARD, "flex-col")}
    >
      <Cover
        card={card}
        failed={failed}
        onFailed={onFailed}
        className="h-[6.5rem] w-full shrink-0"
      />

      <span className="flex min-w-0 flex-1 flex-col gap-1.5 p-3">
        <Chips card={card} isNew={isNew} showSource={showSource} />
        <Hint content={card.item.title} variant="text" truncatedOnly>
          <span className="line-clamp-2 min-h-10 text-sm leading-5 font-medium text-foreground">
            {card.item.title}
          </span>
        </Hint>
        <Meta card={card} className="mt-auto" />
      </span>
    </button>
  );
}

export function SponsoredCard({
  ad,
  failed,
  onFailed,
  onHide,
}: {
  ad: ISponsoredNewsAd;
  failed: boolean;
  onFailed: () => void;
  onHide: () => void;
}) {
  const { t } = useTranslation();

  return (
    <div className="surface-lit group relative flex h-[4.5rem] min-w-0 items-stretch overflow-hidden rounded-xl bg-surface-2 p-1.5 transition-colors hover:bg-surface-3">
      <button
        type="button"
        onClick={() => {
          void api.backend.recordSponsoredAdClick(ad.id).catch(ignoreFailure);
          openLink(ad.targetUrl);
        }}
        className="flex min-w-0 flex-1 items-stretch gap-3 rounded-lg text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/40"
      >
        {ad.image && !failed ? (
          <img
            src={ad.image}
            alt=""
            loading="lazy"
            draggable={false}
            onError={onFailed}
            className="h-full w-[5.5rem] shrink-0 rounded-lg object-cover select-none"
          />
        ) : (
          <span className="flex h-full w-[5.5rem] shrink-0 items-center justify-center rounded-lg bg-surface-3">
            <Newspaper className="size-5 text-faint" />
          </span>
        )}

        <span className="flex min-w-0 flex-1 flex-col justify-center gap-1 pr-8">
          <span className="flex min-w-0 items-center gap-1.5">
            <Chip>{t("app.sponsored")}</Chip>
          </span>
          <Hint content={ad.title} variant="text" truncatedOnly>
            <span className="truncate text-sm font-medium text-foreground">
              {ad.title}
            </span>
          </Hint>
          <span className="flex min-w-0 items-center gap-1 text-xs text-faint">
            <Hint content={ad.cta} variant="text" truncatedOnly>
              <span className="min-w-0 truncate">{ad.cta}</span>
            </Hint>
            <ArrowUpRight className="size-3 shrink-0" />
          </span>
        </span>
      </button>

      <Hint content={t("app.hideAd")}>
        <Button
          type="button"
          size="icon-xs"
          variant="ghost"
          aria-label={t("app.hideAd")}
          onClick={onHide}
          className="absolute top-1.5 right-1.5 text-faint"
        >
          <X className="size-3.5" />
        </Button>
      </Hint>
    </div>
  );
}
