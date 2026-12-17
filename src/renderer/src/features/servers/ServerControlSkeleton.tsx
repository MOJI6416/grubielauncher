import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import {
  ChevronRight,
  Coffee,
  Cpu,
  FolderOpen,
  Joystick,
  MemoryStick,
  Share2,
  Terminal,
  Trash,
  type IconComponent,
} from "@/components/icons";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
} from "@/components/ui/empty";
import { SegmentedSkeleton } from "@renderer/components/SegmentedSkeleton";

function AsideLabel({
  icon: Icon,
  children,
}: {
  icon: IconComponent;
  children: ReactNode;
}) {
  return (
    <span className="flex min-w-0 items-center gap-1.5 text-xs font-medium text-muted-foreground">
      <Icon className="size-3.5 shrink-0" />
      <span className="min-w-0 truncate">{children}</span>
    </span>
  );
}

function AddressSkeleton({ label }: { label: string }) {
  return (
    <div className="flex min-w-0 items-center gap-2 rounded-lg border px-2.5 py-1">
      <span className="min-w-0 flex-1">
        <span className="block truncate text-xs text-faint">{label}</span>
        <span className="flex h-4 items-center">
          <Skeleton className="h-2.5 w-28 rounded" />
        </span>
      </span>
    </div>
  );
}

export function ServerControlSkeleton() {
  const { t } = useTranslation();

  const facts = [
    t("serverSettings.gameMode"),
    t("serverSettings.difficulty"),
    t("serverSettings.maxPlayers"),
    t("serverSettings.whitelist"),
  ];

  return (
    <div
      aria-busy
      className="grid h-full min-h-0 grid-rows-[auto_minmax(0,1fr)] gap-3"
    >
      <header className="surface-lit flex shrink-0 items-center gap-3 rounded-xl bg-surface-2 px-3 py-2.5">
        <Skeleton className="size-11 shrink-0 rounded-lg" />

        <div className="min-w-0">
          <div className="flex h-5 min-w-0 items-center gap-2">
            <span className="size-1.5 shrink-0 rounded-full bg-faint" />
            <Skeleton className="h-3 w-20 rounded" />
          </div>
          <div className="flex h-4 min-w-0 items-center gap-2 text-xs text-faint">
            {[Cpu, Coffee, MemoryStick].map((Icon, index) => (
              <span key={index} className="flex min-w-0 items-center gap-1">
                <Icon className="size-3 shrink-0" />
                <Skeleton className="h-2.5 w-14 rounded" />
              </span>
            ))}
          </div>
        </div>

        <div className="ml-auto flex shrink-0 items-center gap-2">
          <SegmentedSkeleton
            items={(["console", "players", "settings"] as const).map(
              (value) => ({ label: t(`serverManager.view.${value}`) }),
            )}
          />
          <Skeleton className="h-9 w-36 rounded-lg" />
        </div>
      </header>

      <div className="grid min-h-0 grid-cols-[minmax(0,1fr)_19rem] gap-3">
        <section className="surface-lit flex min-h-0 flex-col overflow-hidden rounded-xl bg-surface-2">
          <div className="flex shrink-0 items-center gap-2 border-b px-3 py-2">
            <Terminal className="size-4 shrink-0 text-muted-foreground" />
            <p className="min-w-0 flex-1 truncate text-sm font-semibold">
              {t("serverManager.console")}
            </p>
            <Skeleton className="h-2.5 w-4 rounded" />
            <Skeleton className="size-7 rounded-lg" />
          </div>

          <div className="min-h-0 flex-1 overflow-hidden px-3 py-2">
            <Empty className="h-full border-0 bg-transparent p-4">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <Terminal />
                </EmptyMedia>
                <EmptyDescription>
                  {t("serverManager.consoleEmpty")}
                </EmptyDescription>
              </EmptyHeader>
            </Empty>
          </div>

          <div className="flex shrink-0 items-center gap-2 border-t bg-surface-1 px-3 py-2">
            <ChevronRight className="size-3.5 shrink-0 text-faint" />
            <span className="flex h-8 min-w-0 flex-1 items-center px-2">
              <Skeleton className="h-2.5 w-48 rounded" />
            </span>
            <Skeleton className="h-8 w-24 shrink-0 rounded-lg" />
          </div>
        </section>

        <aside className="surface-lit flex min-h-0 flex-col overflow-hidden rounded-xl bg-surface-2">
          <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-hidden p-3">
            <div className="grid gap-1.5">
              <AsideLabel icon={Share2}>{t("serverManager.share")}</AsideLabel>
              <AddressSkeleton label={t("serverManager.addressLocal")} />
              <AddressSkeleton label={t("serverManager.addressFriends")} />
              <p className="text-xs text-faint">
                {t("serverManager.shareHint")}
              </p>
            </div>

            <div className="grid gap-1.5">
              <AsideLabel icon={Joystick}>
                {t("serverSettings.sections.game")}
              </AsideLabel>
              <div className="grid gap-px overflow-hidden rounded-lg bg-border">
                {facts.map((label) => (
                  <div
                    key={label}
                    className="flex items-center justify-between gap-2 bg-surface-2 px-2.5 py-1"
                  >
                    <span className="truncate text-xs text-muted-foreground">
                      {label}
                    </span>
                    <span className="flex h-4 items-center">
                      <Skeleton className="h-2.5 w-12 rounded" />
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2 border-t bg-surface-1 px-3 py-2">
            <span className="flex h-8 flex-1 items-center gap-1.5 px-2.5 text-body font-medium">
              <FolderOpen className="size-3.5 shrink-0" />
              <span className="truncate">{t("common.openFolder")}</span>
            </span>
            <span className="flex size-8 shrink-0 items-center justify-center text-muted-foreground">
              <Trash className="size-3.5" />
            </span>
          </div>
        </aside>
      </div>
    </div>
  );
}
