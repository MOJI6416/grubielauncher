import { useTranslation } from "react-i18next";
import { FolderOpen, RefreshCw, Rocket } from "@/components/icons";
import { buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

const LINE_WIDTHS = [
  72, 58, 84, 46, 66, 90, 52, 78, 61, 70, 44, 82, 57, 75, 63, 49, 87, 54, 68,
  80, 47, 73, 59, 85, 51, 69, 77, 62, 56, 88,
];

const RUN_WIDTHS = ["w-24", "w-20", "w-28", "w-24", "w-20", "w-28", "w-24"];
const DETAIL_WIDTHS = ["w-28", "w-32", "w-20", "w-36", "w-24", "w-28", "w-32"];

const LEVELS = ["fatal", "error", "warn", "info", "debug"] as const;

const LEVEL_DOT: Record<(typeof LEVELS)[number], string> = {
  fatal: "bg-destructive",
  error: "bg-destructive",
  warn: "bg-warning",
  info: "bg-muted-foreground",
  debug: "bg-faint",
};

export function LogLinesSkeleton() {
  return (
    <div aria-busy className="h-full overflow-hidden py-0.5">
      {LINE_WIDTHS.map((width, index) => (
        <div
          key={index}
          className="flex h-[21px] min-w-0 items-center gap-2 border-l-2 border-transparent px-2"
        >
          <Skeleton className="h-2.5 w-12 shrink-0 rounded" />
          <span className="w-3.5 shrink-0" />
          <Skeleton className="h-2.5 rounded" style={{ width: `${width}%` }} />
        </div>
      ))}
    </div>
  );
}

function RunRowsSkeleton() {
  return (
    <div
      aria-hidden
      className="flex min-h-0 flex-col gap-0.5 overflow-hidden pr-1"
    >
      {RUN_WIDTHS.map((width, index) => (
        <div
          key={index}
          className={cn(
            "flex min-w-0 shrink-0 items-center gap-2 rounded-lg border border-transparent px-2 py-1.5",
            index === 0 && "bg-row-selected",
          )}
        >
          <Skeleton className="size-3.5 shrink-0 rounded-full" />
          <div className="min-w-0 flex-1">
            <div className="flex h-4 items-center">
              <Skeleton className={cn("h-2.5 rounded", width)} />
            </div>
            <div className="flex h-4 items-center">
              <Skeleton className={cn("h-2 rounded", DETAIL_WIDTHS[index])} />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

function LogViewerSkeleton() {
  const { t } = useTranslation();

  return (
    <div className="surface-lit flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden rounded-xl bg-surface-2">
      <div className="flex min-w-0 shrink-0 items-center gap-2 border-b border-border px-2 py-1.5">
        <div className="flex shrink-0 items-center gap-0.5 rounded-lg p-0.5">
          <Skeleton className="h-7 w-24 rounded-md" />
          <Skeleton className="h-7 w-20 rounded-md" />
        </div>
        <Skeleton className="h-8 min-w-0 flex-1 rounded-lg" />
        <Skeleton className="size-8 shrink-0 rounded-lg" />
        <Skeleton className="size-8 shrink-0 rounded-lg" />
        <Skeleton className="size-8 shrink-0 rounded-lg" />
      </div>

      <div className="flex min-w-0 shrink-0 items-center gap-1 border-b border-border px-2 py-1">
        <span className="flex items-center rounded-md bg-surface-3 px-2 py-1 text-xs font-medium text-foreground">
          {t("logs.levels.all")}
          <Skeleton className="ml-1 h-2.5 w-5 rounded" />
        </span>

        {LEVELS.map((level) => (
          <span
            key={level}
            className="flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium text-muted-foreground"
          >
            <span className={cn("size-1.5 rounded-full", LEVEL_DOT[level])} />
            {t(`logs.levels.${level}`)}
            <Skeleton className="h-2.5 w-3 rounded" />
          </span>
        ))}

        <div className="ml-auto flex shrink-0 items-center gap-1">
          <Skeleton className="h-2.5 w-20 rounded" />
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-hidden bg-surface-1">
        <LogLinesSkeleton />
      </div>
    </div>
  );
}

export function LogsSkeleton() {
  const { t } = useTranslation();

  return (
    <div
      aria-busy
      className="grid h-full min-h-0 grid-cols-[13.5rem_minmax(0,1fr)] gap-3"
    >
      <aside className="surface-lit flex min-h-0 flex-col gap-1.5 rounded-xl bg-surface-2 p-2">
        <div className="flex shrink-0 items-center gap-2 pl-2">
          <Rocket className="size-4 shrink-0 text-muted-foreground" />
          <span className="min-w-0 flex-1 truncate text-sm font-semibold text-foreground">
            {t("logs.runs")}
          </span>
          <span
            aria-hidden
            className={cn(
              buttonVariants({ variant: "ghost", size: "icon-sm" }),
              "size-6 text-faint",
            )}
          >
            <RefreshCw className="size-3.5" />
          </span>
        </div>

        <RunRowsSkeleton />

        <span
          aria-hidden
          className={cn(
            buttonVariants({ variant: "ghost", size: "sm" }),
            "mt-auto shrink-0 justify-start bg-transparent text-muted-foreground",
          )}
        >
          <FolderOpen className="size-3.5" />
          {t("logs.openFolder")}
        </span>
      </aside>

      <section className="flex min-h-0 min-w-0 flex-col gap-2.5">
        <LogViewerSkeleton />
      </section>
    </div>
  );
}
