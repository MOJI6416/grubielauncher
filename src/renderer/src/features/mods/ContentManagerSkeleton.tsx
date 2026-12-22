import { useTranslation } from "react-i18next";
import {
  ChevronDown,
  Ellipsis,
  ListFilter,
  Plus,
  Search,
  Sparkles,
} from "@/components/icons";
import { buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

const TITLE_WIDTHS = ["w-2/5", "w-1/3", "w-1/2", "w-1/4", "w-2/5", "w-1/3"];
const LINE_WIDTHS = ["w-3/5", "w-1/2", "w-2/3", "w-2/5", "w-1/2", "w-3/5"];

export type ContentRowsVariant = "library" | "catalog";

function ContentRowSkeleton({
  index,
  variant,
}: {
  index: number;
  variant: ContentRowsVariant;
}) {
  return (
    <div className="h-14 shrink-0">
      <div className="flex h-13 min-w-0 items-center gap-3 rounded-xl bg-surface-2 pr-2 pl-2.5">
        <Skeleton className="size-9 shrink-0 rounded-lg" />

        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <div className="flex h-5 min-w-0 items-center gap-1.5">
            <Skeleton
              className={cn(
                "h-3 rounded",
                TITLE_WIDTHS[index % TITLE_WIDTHS.length],
              )}
            />
            <Skeleton className="h-2.5 w-10 shrink-0 rounded" />
          </div>
          <div className="flex h-4 min-w-0 items-center">
            <Skeleton
              className={cn(
                "h-2.5 rounded",
                LINE_WIDTHS[index % LINE_WIDTHS.length],
              )}
            />
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {variant === "catalog" && (
            <span className="flex min-w-16 shrink-0 items-center justify-end">
              <Skeleton className="h-2.5 w-10 rounded" />
            </span>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-1">
          {variant === "catalog" ? (
            <Skeleton className="h-7 w-24 rounded-lg" />
          ) : (
            <Skeleton className="mx-1 h-[1.15rem] w-8 rounded-full" />
          )}
          <span
            className={cn("shrink-0", variant === "catalog" ? "size-7" : "size-8")}
          />
        </div>
      </div>
    </div>
  );
}

export function ContentRowsSkeleton({
  rows = 12,
  variant = "library",
  className,
}: {
  rows?: number;
  variant?: ContentRowsVariant;
  className?: string;
}) {
  return (
    <div
      aria-hidden
      className={cn("flex min-h-0 flex-col overflow-hidden", className)}
    >
      {Array.from({ length: rows }, (_, index) => (
        <ContentRowSkeleton key={index} index={index} variant={variant} />
      ))}
    </div>
  );
}

function Segment({ label, active }: { label: string; active?: boolean }) {
  return (
    <span
      className={cn(
        "flex h-7 min-w-0 items-center justify-center rounded-md px-2.5 text-xs font-medium whitespace-nowrap",
        active ? "bg-surface-3 text-foreground" : "text-muted-foreground",
      )}
    >
      <span className="truncate">{label}</span>
    </span>
  );
}

function ContentToolbarSkeleton({ canManage }: { canManage: boolean }) {
  const { t } = useTranslation();
  const searchLabel = t("modManager.searchLibrary");

  return (
    <div className="mb-3 flex h-9 min-w-0 shrink-0 items-center gap-2">
      <div className="flex shrink-0 items-center gap-0.5 rounded-lg bg-surface-2 p-0.5">
        <Segment active label={t("modManager.library")} />
        <Segment label={t("modManager.catalog")} />
      </div>

      <div className="flex shrink-0 items-center gap-0.5 rounded-lg bg-surface-2 p-0.5">
        <span className="flex h-7 items-center gap-1.5 rounded-md bg-surface-3 px-2.5">
          <Skeleton className="size-3.5 rounded" />
          <Skeleton className="h-2.5 w-9 rounded" />
        </span>
        <span className="flex size-7 items-center justify-center">
          <Skeleton className="size-3.5 rounded" />
        </span>
        <span className="flex size-7 items-center justify-center">
          <Skeleton className="size-3.5 rounded" />
        </span>
      </div>

      <div className="relative w-full max-w-90 min-w-36 flex-1">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-faint" />
        <div className="flex h-9 w-full min-w-0 items-center rounded-lg border border-input bg-background pr-9 pl-9 text-body leading-5 text-faint dark:bg-input/30">
          <span className="truncate">{searchLabel}</span>
        </div>
        <span className="absolute top-1/2 right-1 flex size-7 -translate-y-1/2 items-center justify-center [&_svg]:size-3.5">
          <ListFilter />
        </span>
      </div>

      <span
        className={cn(
          buttonVariants({ variant: "outline" }),
          "shrink-0 gap-1.5 text-body",
        )}
      >
        {t("modManager.librarySorts.name")}
        <ChevronDown className="size-3.5 text-faint" />
      </span>

      <span className="ml-auto" />

      <span
        className={cn(
          buttonVariants({ variant: "outline", size: "icon" }),
          "shrink-0",
        )}
      >
        <Sparkles />
      </span>

      {canManage && (
        <>
          <span
            className={cn(
              buttonVariants({ variant: "outline", size: "icon" }),
              "shrink-0",
            )}
          >
            <Ellipsis />
          </span>
          <span className="flex shrink-0 items-center">
            <span
              className={cn(
                buttonVariants({ variant: "outline" }),
                "rounded-r-none border-r-0 text-body",
              )}
            >
              <Plus />
              {t("common.add")}
            </span>
            <span
              className={cn(
                buttonVariants({ variant: "outline", size: "icon" }),
                "w-8 rounded-l-none",
              )}
            >
              <ChevronDown />
            </span>
          </span>
        </>
      )}
    </div>
  );
}

export function ContentManagerSkeleton({
  canManage = true,
}: {
  canManage?: boolean;
}) {
  return (
    <div
      aria-busy
      className="relative flex h-full min-h-0 min-w-0 flex-col overflow-hidden"
    >
      <ContentToolbarSkeleton canManage={canManage} />

      <div className="flex min-h-0 min-w-0 flex-1 gap-4">
        <div className="relative flex min-h-0 min-w-0 flex-1 flex-col gap-2">
          <div className="min-h-0 flex-1 overflow-hidden rounded-xl">
            <ContentRowsSkeleton />
          </div>
        </div>
      </div>
    </div>
  );
}
