import { useTranslation } from "react-i18next";
import { Blocks, FolderOpen, Import } from "@/components/icons";
import { buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

export const WORLD_TABS = [
  "overview",
  "stats",
  "datapacks",
  "chunks",
  "backups",
] as const;

const FACT_KEYS = [
  "worlds.lastPlayed",
  "worlds.size",
  "worlds.worldDays",
  "worlds.spawn",
  "worlds.seed",
  "worlds.folder",
];

const FACT_WIDTHS = ["w-20", "w-14", "w-10", "w-24", "w-36", "w-28"];
const TITLE_WIDTHS = ["w-3/5", "w-2/5", "w-1/2", "w-3/4", "w-1/3", "w-2/3"];
const META_WIDTHS = ["w-2/5", "w-1/2", "w-1/3", "w-2/5", "w-1/2", "w-1/4"];

export function WorldRowsSkeleton({
  rows = 8,
  selectFirst = false,
  catalog = false,
  className,
}: {
  rows?: number;
  selectFirst?: boolean;
  catalog?: boolean;
  className?: string;
}) {
  return (
    <div aria-hidden className={cn("flex flex-col gap-0.5 pr-1", className)}>
      {Array.from({ length: rows }, (_, index) => (
        <div
          key={index}
          className={cn(
            "flex h-13 w-full min-w-0 shrink-0 items-center gap-3 rounded-lg px-2",
            selectFirst && index === 0 && "bg-row-selected",
          )}
        >
          <Skeleton className="size-9 shrink-0 rounded-md" />
          <div className="flex min-w-0 flex-1 flex-col">
            <div className="flex h-5 items-center">
              <Skeleton
                className={cn(
                  "h-3 rounded",
                  TITLE_WIDTHS[index % TITLE_WIDTHS.length],
                )}
              />
            </div>
            <div className="flex h-4 items-center">
              <Skeleton
                className={cn(
                  "h-2.5 rounded",
                  META_WIDTHS[index % META_WIDTHS.length],
                )}
              />
            </div>
          </div>
          {catalog && (
            <>
              <div className="flex size-8 shrink-0 items-center justify-center">
                <Skeleton className="size-4 rounded" />
              </div>
              <Skeleton className="h-7 w-20 shrink-0 rounded-lg" />
            </>
          )}
        </div>
      ))}
    </div>
  );
}

export function WorldsViewSwitchSkeleton({
  view = "worlds",
}: {
  view?: "worlds" | "schematics";
}) {
  const { t } = useTranslation();
  const segments = [
    { value: "worlds", label: t("worlds.title") },
    { value: "schematics", label: t("schematics.title") },
  ];

  return (
    <div className="grid w-full min-w-0 shrink-0 auto-cols-fr grid-flow-col items-center gap-0.5 rounded-lg bg-surface-2 p-0.5">
      {segments.map((segment) => (
        <span
          key={segment.value}
          className={cn(
            "flex h-7 min-w-0 items-center justify-center gap-1.5 rounded-md px-2.5 text-xs font-medium whitespace-nowrap",
            segment.value === view
              ? "bg-surface-3 text-foreground"
              : "text-muted-foreground",
          )}
        >
          <span className="truncate">{segment.label}</span>
          <Skeleton className="h-2.5 w-3 shrink-0 rounded" />
        </span>
      ))}
    </div>
  );
}

export function WorldDetailSkeleton() {
  const { t } = useTranslation();

  return (
    <div className="surface-lit flex min-h-0 flex-col overflow-hidden rounded-xl bg-surface-2">
      <div className="flex shrink-0 items-center gap-3 px-4 pt-3 pb-2">
        <Skeleton className="size-11 shrink-0 rounded-lg" />

        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <div className="flex h-6 items-center">
            <Skeleton className="h-3.5 w-40 rounded" />
          </div>
          <div className="flex h-5 items-center">
            <Skeleton className="h-2.5 w-56 rounded" />
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <Skeleton className="h-9 w-20 rounded-lg" />
          <Skeleton className="size-9 rounded-lg" />
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-3 border-b border-border px-4">
        <div className="flex shrink-0 items-center gap-4">
          {WORLD_TABS.map((tab) => (
            <span
              key={tab}
              className={cn(
                "relative -mb-px flex h-9 items-center border-b-2 border-transparent text-body font-medium whitespace-nowrap",
                tab === "overview"
                  ? "text-foreground"
                  : "text-muted-foreground",
              )}
            >
              {t(`worlds.tabs.${tab}`)}
              {tab === "overview" && (
                <span
                  aria-hidden
                  className="absolute inset-x-0 -bottom-0.5 h-0.5 rounded-full bg-primary"
                />
              )}
            </span>
          ))}
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-hidden p-4">
        <dl className="flex min-w-0 flex-col">
          {FACT_KEYS.map((key, index) => (
            <div key={key} className="flex h-8 min-w-0 items-center gap-4">
              <dt className="shrink-0 text-sm text-muted-foreground">
                {t(key)}
              </dt>
              <span className="flex min-w-0 flex-1 justify-end">
                <Skeleton className={cn("h-3 rounded", FACT_WIDTHS[index])} />
              </span>
            </div>
          ))}
        </dl>
      </div>
    </div>
  );
}

const footerButton = cn(
  buttonVariants({ variant: "ghost", size: "sm" }),
  "min-w-0 flex-auto justify-start px-2 text-muted-foreground",
);

export function WorldsSkeleton() {
  const { t } = useTranslation();

  return (
    <div
      aria-busy
      className="grid h-full min-h-0 grid-cols-[17rem_minmax(0,1fr)] gap-3"
    >
      <div className="surface-lit flex min-h-0 flex-col gap-2 rounded-xl bg-surface-2 p-2">
        <WorldsViewSwitchSkeleton />

        <div className="flex items-center gap-1.5">
          <Skeleton className="h-8 min-w-0 flex-1 rounded-lg" />
          <Skeleton className="size-8 shrink-0 rounded-lg" />
        </div>

        <div className="min-h-0 flex-1 overflow-hidden">
          <WorldRowsSkeleton selectFirst />
        </div>

        <div aria-hidden className="flex shrink-0 items-center gap-1">
          <span className={footerButton}>
            <Import />
            <span className="truncate">{t("worlds.import")}</span>
          </span>
          <span className={footerButton}>
            <Blocks />
            <span className="truncate">{t("worldCatalog.openWorlds")}</span>
          </span>
          <span
            className={cn(
              buttonVariants({ variant: "ghost", size: "icon-sm" }),
              "shrink-0 text-muted-foreground",
            )}
          >
            <FolderOpen />
          </span>
        </div>
      </div>

      <WorldDetailSkeleton />
    </div>
  );
}
