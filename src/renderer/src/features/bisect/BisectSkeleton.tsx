import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import {
  HelpCircle,
  MessageSquareReply,
  Pin,
  Play,
  RotateCcw,
  SquareSplitHorizontal,
  type IconComponent,
} from "@/components/icons";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

export type BisectSkeletonVariant = "setup" | "session";

const ROW_WIDTHS = [
  "w-2/5",
  "w-1/2",
  "w-1/3",
  "w-3/5",
  "w-2/5",
  "w-1/4",
  "w-1/2",
  "w-1/3",
  "w-2/5",
  "w-3/5",
  "w-1/2",
  "w-1/3",
];

function HowRow({ icon: Icon, text }: { icon: IconComponent; text: string }) {
  return (
    <li className="flex items-start gap-2.5 px-3.5 py-2 text-xs leading-snug">
      <Icon className="mt-px size-3.5 shrink-0 text-faint" />
      <span className="min-w-0 text-muted-foreground">{text}</span>
    </li>
  );
}

export function BisectHowCard() {
  const { t } = useTranslation();

  return (
    <section className="surface-lit flex min-h-0 min-w-0 shrink-0 flex-col overflow-hidden rounded-xl bg-surface-2">
      <header className="flex h-10 shrink-0 items-center gap-2 px-4">
        <HelpCircle className="size-4 shrink-0 text-muted-foreground" />
        <h3 className="min-w-0 flex-1 truncate text-sm font-semibold text-foreground">
          {t("bisect.how.title")}
        </h3>
      </header>
      <div className="min-h-0 flex-1">
        <ul className="py-1">
          <HowRow icon={SquareSplitHorizontal} text={t("bisect.how.split")} />
          <HowRow icon={Play} text={t("bisect.how.play")} />
          <HowRow icon={MessageSquareReply} text={t("bisect.how.answer")} />
          <HowRow icon={RotateCcw} text={t("bisect.how.restore")} />
        </ul>
      </div>
    </section>
  );
}

export function BisectIntroCard() {
  const { t } = useTranslation();

  return (
    <div className="surface-lit shrink-0 rounded-xl bg-surface-2 px-3.5 py-3">
      <div className="flex items-center gap-2">
        <SquareSplitHorizontal className="size-4 shrink-0 text-muted-foreground" />
        <h2 className="text-sm font-semibold">{t("bisect.title")}</h2>
      </div>
      <p className="mt-1 text-xs leading-snug text-muted-foreground">
        {t("bisect.intro")}
      </p>
    </div>
  );
}

export function BisectFileRowsSkeleton({
  checkbox = false,
  rows = 12,
}: {
  checkbox?: boolean;
  rows?: number;
}) {
  return (
    <div aria-hidden className="flex flex-col overflow-hidden">
      {Array.from({ length: rows }, (_, index) => (
        <div
          key={index}
          className="flex h-[34px] w-full shrink-0 items-center gap-2 rounded-lg px-2"
        >
          {checkbox && <Skeleton className="size-4 shrink-0 rounded-[4px]" />}
          <Skeleton className="size-6 shrink-0 rounded-md" />
          <Skeleton
            className={cn(
              "h-2.5 rounded",
              ROW_WIDTHS[index % ROW_WIDTHS.length],
            )}
          />
        </div>
      ))}
    </div>
  );
}

function StepCardSkeleton({ actions }: { actions: boolean }) {
  return (
    <div className="surface-lit shrink-0 rounded-xl bg-surface-2 px-3.5 py-3">
      <div className="flex h-5 items-center gap-2">
        <SquareSplitHorizontal className="size-4 shrink-0 text-muted-foreground" />
        <Skeleton className="h-3 w-28 rounded" />
        {actions && <Skeleton className="ml-auto h-2.5 w-20 rounded" />}
      </div>
      {actions && <Skeleton className="mt-2 h-1 w-full rounded-full" />}
      <div className={cn("flex flex-col", actions ? "mt-2" : "mt-1")}>
        <div className="flex h-4 items-center">
          <Skeleton className="h-2.5 w-11/12 rounded" />
        </div>
        <div className="flex h-4 items-center">
          <Skeleton className="h-2.5 w-3/5 rounded" />
        </div>
      </div>
      {actions && (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Skeleton className="h-9 w-28 rounded-lg" />
          <Skeleton className="h-9 w-16 rounded-lg" />
          <Skeleton className="h-9 w-16 rounded-lg" />
        </div>
      )}
    </div>
  );
}

function SessionSwitchSkeleton() {
  const { t } = useTranslation();
  const segments = [t("bisect.list.off"), t("bisect.list.on")];

  return (
    <div className="flex shrink-0 items-center gap-0.5 rounded-lg bg-surface-2 p-0.5">
      {segments.map((label, index) => (
        <span
          key={label}
          className={cn(
            "flex h-7 min-w-0 items-center justify-center gap-1.5 rounded-md px-2.5 text-xs font-medium whitespace-nowrap",
            index === 0
              ? "bg-surface-3 text-foreground"
              : "text-muted-foreground",
          )}
        >
          <span className="truncate">{label}</span>
          <Skeleton className="h-2.5 w-3 shrink-0 rounded" />
        </span>
      ))}
    </div>
  );
}

function FileListSkeleton({
  header,
  checkbox,
}: {
  header: ReactNode;
  checkbox: boolean;
}) {
  return (
    <section className="surface-lit flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl bg-surface-2">
      <header className="flex h-9 shrink-0 items-center gap-2 border-b border-border pr-1.5 pl-2.5">
        {header}
      </header>
      <div className="shrink-0 border-b border-border px-1.5 py-1">
        <Skeleton className="h-7 w-full rounded-lg" />
      </div>
      <div className="min-h-0 flex-1 overflow-hidden p-1">
        <BisectFileRowsSkeleton checkbox={checkbox} />
      </div>
    </section>
  );
}

function StatLineSkeleton({ label }: { label?: string }) {
  return (
    <div className="flex h-4 items-center justify-between gap-2 text-xs">
      {label ? (
        <span className="min-w-0 truncate text-muted-foreground">{label}</span>
      ) : (
        <Skeleton className="h-2.5 w-24 rounded" />
      )}
      <Skeleton className="h-2.5 w-8 shrink-0 rounded" />
    </div>
  );
}

export function BisectSkeleton({
  variant,
}: {
  variant?: BisectSkeletonVariant;
}) {
  const { t } = useTranslation();

  const statLabels =
    variant === "setup"
      ? [
          t("bisect.setup.suspects"),
          t("bisect.setup.kept"),
          t("bisect.setup.runs"),
        ]
      : variant === "session"
        ? [
            t("bisect.session.started"),
            t("bisect.session.answers"),
            t("bisect.setup.suspects"),
          ]
        : [undefined, undefined, undefined];

  const listHeader =
    variant === "setup" ? (
      <>
        <Pin className="size-4 shrink-0 text-muted-foreground" />
        <span className="shrink-0 text-sm font-semibold text-foreground">
          {t("bisect.setup.keepTitle")}
        </span>
        <span className="min-w-0 flex-1 truncate text-xs text-faint">
          {t("bisect.setup.keepHint")}
        </span>
      </>
    ) : variant === "session" ? (
      <SessionSwitchSkeleton />
    ) : (
      <Skeleton className="h-7 w-40 rounded-lg" />
    );

  return (
    <div
      aria-busy
      className="grid h-full min-h-0 grid-cols-[minmax(0,1fr)_306px] grid-rows-[minmax(0,1fr)] gap-3"
    >
      <div className="flex min-h-0 flex-col gap-3">
        {variant === "setup" ? (
          <BisectIntroCard />
        ) : (
          <StepCardSkeleton actions={variant === "session"} />
        )}
        <FileListSkeleton header={listHeader} checkbox={variant === "setup"} />
      </div>

      <div className="flex min-h-0 flex-col gap-3">
        <BisectHowCard />
        <section className="surface-lit flex shrink-0 flex-col gap-1.5 rounded-xl bg-surface-2 p-3">
          {statLabels.map((label, index) => (
            <StatLineSkeleton key={index} label={label} />
          ))}
          {variant === "session" ? (
            <div className="mt-1.5 flex items-center gap-2">
              <Skeleton className="h-8 w-20 rounded-lg" />
              <Skeleton className="ml-auto h-8 w-24 rounded-lg" />
            </div>
          ) : (
            <Skeleton className="mt-1.5 h-9 w-full rounded-lg" />
          )}
        </section>
      </div>
    </div>
  );
}
