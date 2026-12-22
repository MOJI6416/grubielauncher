import { useTranslation } from "react-i18next";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PageHeader } from "@renderer/components/layout/PageHeader";

export type WardrobeMode = "wardrobe" | "catalog";

const STAGE_TOOLS = 8;

export function WardrobeHeader({
  mode,
  onModeChange,
}: {
  mode: WardrobeMode;
  onModeChange?: (mode: WardrobeMode) => void;
}) {
  const { t } = useTranslation();

  return (
    <>
      <PageHeader title={t("shell.nav.wardrobe")} />

      <Tabs
        value={mode}
        onValueChange={(next) => onModeChange?.(next as WardrobeMode)}
        className="shrink-0 gap-0 border-b border-border"
      >
        <TabsList
          variant="line"
          aria-label={t("shell.nav.wardrobe")}
          className="h-10 gap-0 p-0"
        >
          <TabsTrigger value="wardrobe">{t("manageSkins.tabMine")}</TabsTrigger>
          <TabsTrigger value="catalog">
            {t("manageSkins.tabCatalog")}
          </TabsTrigger>
        </TabsList>
      </Tabs>
    </>
  );
}

function SkinStageSkeleton({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        "surface-lit flex min-h-0 flex-col overflow-hidden rounded-xl bg-surface-2",
        className,
      )}
    >
      <div className="relative flex min-h-0 flex-1 items-center justify-center">
        <Skeleton className="absolute top-2 left-2 h-5 w-16 rounded-lg" />
        <Skeleton className="h-3/5 max-h-64 w-1/4 max-w-24 rounded-lg" />
      </div>
      <div className="flex shrink-0 items-center justify-center gap-0.5 px-1.5 py-1">
        {Array.from({ length: STAGE_TOOLS }, (_, index) => (
          <div key={index} className="flex size-8 items-center justify-center">
            <Skeleton className="size-4 rounded" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function WardrobeBodySkeleton() {
  return (
    <div aria-busy className="flex h-full min-h-0 flex-col gap-3">
      <div className="flex h-8 shrink-0 items-center gap-2">
        <Skeleton className="h-8 min-w-40 flex-1 rounded-lg" />
        <Skeleton className="h-8 w-16 shrink-0 rounded-lg" />
        <Skeleton className="size-8 shrink-0 rounded-lg" />
        <Skeleton className="h-8 w-28 shrink-0 rounded-lg" />
      </div>

      <div className="grid min-h-0 flex-1 gap-3 lg:grid-cols-[minmax(0,5fr)_minmax(0,4fr)_300px]">
        <div className="surface-lit grid min-h-0 grid-cols-[repeat(auto-fill,minmax(104px,1fr))] content-start gap-2 overflow-hidden rounded-xl bg-surface-2 p-2.5">
          {Array.from({ length: 12 }, (_, index) => (
            <div key={index} className="flex flex-col items-center gap-1 p-2">
              <Skeleton className="h-24 w-12 rounded-md" />
              <div className="flex h-4 w-full items-center justify-center">
                <Skeleton className="h-2.5 w-3/4 rounded" />
              </div>
            </div>
          ))}
        </div>

        <SkinStageSkeleton />

        <div className="surface-lit flex min-h-0 flex-col gap-2 overflow-hidden rounded-xl bg-surface-2 p-3">
          <div className="flex h-8 shrink-0 items-center gap-2">
            <Skeleton className="size-4 shrink-0 rounded" />
            <Skeleton className="h-3.5 w-28 rounded" />
            <Skeleton className="ml-auto size-6 shrink-0 rounded-lg" />
            <Skeleton className="size-6 shrink-0 rounded-lg" />
          </div>
          <div className="grid shrink-0 gap-1.5">
            <Skeleton className="h-3 w-14 rounded" />
            <Skeleton className="h-8 w-full rounded-lg" />
          </div>
          <Skeleton className="h-3 w-16 shrink-0 rounded" />
          <div className="grid shrink-0 gap-1.5">
            <Skeleton className="h-3 w-16 rounded" />
            <Skeleton className="h-16 w-12 rounded-lg" />
          </div>
          <div className="mt-auto flex shrink-0 gap-1.5">
            <Skeleton className="h-8 flex-1 rounded-lg" />
            <Skeleton className="size-8 rounded-lg" />
            <Skeleton className="size-8 rounded-lg" />
            <Skeleton className="size-8 rounded-lg" />
          </div>
        </div>
      </div>
    </div>
  );
}

export function SkinCatalogGridSkeleton({ tiles = 18 }: { tiles?: number }) {
  return (
    <div
      aria-busy
      className="grid min-h-0 flex-1 grid-cols-[repeat(auto-fill,minmax(96px,1fr))] content-start gap-2 overflow-hidden p-2.5"
    >
      {Array.from({ length: tiles }, (_, index) => (
        <div key={index} className="flex flex-col items-center gap-1 p-1.5">
          <Skeleton className="aspect-square w-full rounded-lg" />
          <div className="flex h-4 w-full items-center justify-center">
            <Skeleton className="h-2.5 w-2/3 rounded" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function SkinCatalogSkeleton() {
  return (
    <div aria-busy className="flex h-full min-h-0 flex-col gap-3">
      <div className="flex h-8 shrink-0 items-center gap-2">
        <Skeleton className="h-8 w-40 shrink-0 rounded-lg" />
        <Skeleton className="h-8 w-44 shrink-0 rounded-lg" />
        <Skeleton className="h-8 min-w-0 flex-1 rounded-lg" />
        <Skeleton className="h-8 w-32 shrink-0 rounded-lg" />
        <Skeleton className="size-8 shrink-0 rounded-lg" />
      </div>

      <div className="grid min-h-0 flex-1 gap-3 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="surface-lit flex min-h-0 min-w-0 flex-col overflow-hidden rounded-xl bg-surface-2">
          <SkinCatalogGridSkeleton />
        </div>

        <div className="flex min-h-0 flex-col gap-2.5">
          <SkinStageSkeleton className="flex-1" />
          <div className="surface-lit grid shrink-0 gap-2 rounded-xl bg-surface-2 p-3">
            <Skeleton className="h-3.5 w-32 rounded" />
            <Skeleton className="h-2.5 w-40 rounded" />
            <Skeleton className="h-8 w-full rounded-lg" />
          </div>
        </div>
      </div>
    </div>
  );
}

export function WardrobeSkeleton({ mode }: { mode: WardrobeMode }) {
  return (
    <div className="flex h-full min-h-0 flex-col gap-3">
      <WardrobeHeader mode={mode} />
      <div className="min-h-0 flex-1">
        {mode === "catalog" ? (
          <SkinCatalogSkeleton />
        ) : (
          <WardrobeBodySkeleton />
        )}
      </div>
    </div>
  );
}
