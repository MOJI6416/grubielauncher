import { useTranslation } from "react-i18next";
import { Plus } from "@/components/icons";
import { buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";
import { Panel } from "@renderer/components/layout/Panel";

const JVM_PRESETS = ["utf8", "fullTrace", "ipv4"];
const CHIP_WIDTHS = ["w-36", "w-52", "w-28", "w-44", "w-32", "w-40", "w-24"];

function TabCountSkeleton() {
  return <Skeleton className="h-2.5 w-3 rounded" />;
}

export function ArgumentsSkeleton() {
  const { t } = useTranslation();

  return (
    <Panel
      aria-busy
      className="h-full"
      bodyClassName="flex min-h-0 flex-col gap-3 p-4"
    >
      <Tabs value="jvm" className="flex min-h-0 flex-1 flex-col gap-3">
        <div className="flex h-9 shrink-0 items-center gap-3 border-b border-border">
          <TabsList
            variant="line"
            className="h-9 shrink-0 justify-start gap-0 p-0"
          >
            <TabsTrigger value="jvm">
              {t("arguments.jvm")}
              <TabCountSkeleton />
            </TabsTrigger>
            <TabsTrigger value="game">
              {t("arguments.game")}
              <TabCountSkeleton />
            </TabsTrigger>
          </TabsList>
          <span className="ml-auto flex shrink-0 items-center gap-2 text-body text-muted-foreground">
            {t("arguments.rawMode")}
            <Skeleton className="h-3.5 w-6 rounded-full" />
          </span>
        </div>

        <div className="flex min-h-0 flex-1 flex-col gap-3">
          <div className="flex h-5 items-center gap-2">
            <Skeleton className="h-2.5 w-32 rounded" />
            <Skeleton className="h-2.5 w-12 rounded" />
            <Skeleton className="h-2.5 w-40 rounded" />
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-body text-muted-foreground">
              {t("arguments.presets")}
            </span>
            {JVM_PRESETS.map((preset) => (
              <span
                key={preset}
                className={cn(
                  buttonVariants({ variant: "outline", size: "sm" }),
                  "pointer-events-none h-7 rounded-full px-2.5 text-xs",
                )}
              >
                <Plus className="size-3" />
                {t(`arguments.preset.${preset}`)}
              </span>
            ))}
          </div>

          <div className="relative min-h-0 flex-1">
            <div className="flex h-full min-h-24 flex-wrap content-start items-start gap-1.5 overflow-hidden rounded-lg border border-border bg-surface-1 p-2.5">
              {CHIP_WIDTHS.map((width, index) => (
                <Skeleton
                  key={index}
                  className={cn("h-6.5 rounded-md", width)}
                />
              ))}
            </div>
          </div>
        </div>
      </Tabs>
    </Panel>
  );
}
