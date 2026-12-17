import { useTranslation } from "react-i18next";
import {
  ChevronRight,
  FileCog,
  FileSearch,
  FolderOpen,
  TextSearch,
} from "@/components/icons";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import {
  Empty,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { SegmentedSkeleton } from "@renderer/components/SegmentedSkeleton";

const LINE_WIDTHS = [
  46, 30, 62, 54, 22, 0, 38, 70, 58, 26, 0, 44, 66, 34, 50, 18, 0, 40, 60, 28,
  52, 36,
];
const GROUP_WIDTHS = ["w-3/5", "w-2/5", "w-1/2", "w-2/3", "w-1/3", "w-1/2"];

export function ConfigEditorSkeleton() {
  return (
    <div
      aria-busy
      className="relative min-h-0 flex-1 overflow-hidden"
    >
      <div
        aria-hidden
        className="pointer-events-none absolute inset-y-0 left-0 border-r border-border/60 bg-surface-1/60"
        style={{ width: 38 }}
      />
      <div
        aria-hidden
        className="flex flex-col py-3 pr-3"
        style={{ paddingLeft: 50 }}
      >
        {LINE_WIDTHS.map((width, index) => (
          <div key={index} className="flex h-5 shrink-0 items-center">
            {width > 0 && (
              <Skeleton
                className="h-2.5 rounded"
                style={{ width: `${width}%` }}
              />
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

export function ConfigsSkeleton({ rows = 9 }: { rows?: number }) {
  const { t } = useTranslation();

  return (
    <div
      aria-busy
      className="grid h-full min-h-0 grid-cols-[minmax(0,15rem)_minmax(0,1fr)] gap-4"
    >
      <div className="surface-lit flex min-h-0 flex-col gap-2 rounded-xl bg-surface-2 p-2">
        <Skeleton className="h-8 w-full shrink-0 rounded-lg" />

        <div className="flex shrink-0 items-center gap-1">
          <SegmentedSkeleton
            stretch
            className="min-w-0 flex-1"
            items={[
              {
                label: t("configs.searchMode.files"),
                icon: <FileSearch />,
              },
              {
                label: t("configs.searchMode.content"),
                icon: <TextSearch />,
              },
            ]}
          />
          <span className="flex size-8 shrink-0 items-center justify-center">
            <Skeleton className="size-4 rounded" />
          </span>
        </div>

        <div className="min-h-0 flex-1 overflow-hidden">
          <div className="flex flex-col gap-0.5 pr-2">
            {Array.from({ length: rows }, (_, index) => (
              <div
                key={index}
                className="flex h-8 w-full min-w-0 items-center gap-1.5 rounded-lg px-1.5"
              >
                <ChevronRight className="size-3.5 shrink-0 text-faint" />
                <Skeleton className="size-4 shrink-0 rounded" />
                <span className="flex min-w-0 flex-1 items-center">
                  <Skeleton
                    className={cn(
                      "h-2.5 rounded",
                      GROUP_WIDTHS[index % GROUP_WIDTHS.length],
                    )}
                  />
                </span>
                <Skeleton className="h-2.5 w-3 shrink-0 rounded" />
              </div>
            ))}
          </div>
        </div>

        <span className="flex h-8 shrink-0 items-center gap-1.5 px-2.5 text-body font-medium text-muted-foreground">
          <FolderOpen className="size-4 shrink-0" />
          <span className="truncate">{t("common.openFolder")}</span>
        </span>
      </div>

      <div className="surface-lit flex min-h-0 min-w-0 flex-col overflow-hidden rounded-xl bg-surface-2">
        <div className="flex min-h-0 flex-1 flex-col">
          <Empty className="h-full">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <FileCog />
              </EmptyMedia>
              <EmptyTitle>{t("configs.pickFile")}</EmptyTitle>
            </EmptyHeader>
          </Empty>
        </div>
      </div>
    </div>
  );
}
