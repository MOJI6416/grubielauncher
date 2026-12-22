import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import {
  Boxes,
  ChevronRight,
  Copy,
  Earth,
  Fingerprint,
  Globe,
  LayoutGrid,
  Package,
  PackageCheck,
  Palette,
  Plug,
  Server,
  Shirt,
  Star,
  Target,
  Trophy,
  Users,
  type IconComponent,
} from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Empty, EmptyDescription } from "@/components/ui/empty";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";
import { HelpHint } from "@renderer/components/layout/HelpHint";
import { PageHeader } from "@renderer/components/layout/PageHeader";
import { Panel, PanelTitle } from "@renderer/components/layout/Panel";
import { SegmentedSkeleton } from "@renderer/components/SegmentedSkeleton";
import {
  CATEGORY_ICON,
  CATEGORY_ORDER,
  DIFFICULTY_ORDER,
} from "@renderer/utilities/achievements";
import { GalleryCardSkeleton } from "@renderer/features/theme/GalleryCard";
import { InstallHints, PublishingHints } from "./ProfileHints";
import {
  PROFILE_TAB_LABEL,
  profileTabs,
  type ProfileSection,
} from "./sections";

const PANEL_BODY = "flex min-h-0 flex-col gap-2 px-4 pb-4";
const PEOPLE_WIDTHS = ["w-24", "w-16", "w-20"];
const CHASE_WIDTHS = ["w-2/5", "w-1/2", "w-1/3", "w-3/5"];
const CARD_WIDTHS = ["w-2/5", "w-1/2", "w-1/3", "w-3/5"];
const BOARD_WIDTHS = ["w-24", "w-16", "w-20", "w-28", "w-14"];
const MODPACK_WIDTHS = ["w-40", "w-28", "w-36"];
const PACK_WIDTHS = ["w-36", "w-28", "w-44", "w-32"];
const SKIN_WIDTHS = ["w-16", "w-12", "w-20", "w-14"];
const ACHIEVEMENT_STATUSES = ["all", "unlocked", "locked"];

export const SKIN_SHELF_GRID =
  "grid grid-cols-[repeat(auto-fill,minmax(7.5rem,1fr))] gap-2";
export const THEME_SHELF_GRID =
  "grid grid-cols-[repeat(auto-fill,minmax(11rem,1fr))] gap-2";

function IconSlot({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        "flex size-8 shrink-0 items-center justify-center",
        className,
      )}
    >
      <Skeleton className="size-4 rounded" />
    </div>
  );
}

export function ProfilePeopleRowsSkeleton() {
  return (
    <div
      aria-busy
      className="-mx-1.5 flex min-h-0 flex-1 flex-col gap-0.5 overflow-hidden"
    >
      {PEOPLE_WIDTHS.map((width, index) => (
        <div
          key={index}
          className="flex h-8 shrink-0 items-center gap-2 px-1.5"
        >
          <Skeleton className="size-5 shrink-0 rounded-lg" />
          <Skeleton className={cn("h-2.5 rounded", width)} />
        </div>
      ))}
    </div>
  );
}

export function ProfileIdentityRailSkeleton({ isOwner }: { isOwner: boolean }) {
  const { t } = useTranslation();
  const stats = [
    t("accountInfo.playTime"),
    t("achievements.title"),
    ...(isOwner ? [] : [t("accountInfo.friends")]),
  ];

  return (
    <aside
      aria-busy
      className="surface-lit flex w-72 shrink-0 flex-col gap-5 overflow-hidden rounded-xl bg-surface-2 p-4"
    >
      <div className="flex shrink-0 flex-col items-center gap-3">
        <Skeleton className="size-[88px] shrink-0 rounded-xl" />
        <div className="flex w-full min-w-0 flex-col items-center gap-1">
          <div className="flex h-7 w-full min-w-0 items-center justify-center gap-1.5">
            <Skeleton className="h-5 w-32 rounded" />
            <div className="flex size-6 shrink-0 items-center justify-center">
              <Skeleton className="size-4 rounded" />
            </div>
          </div>
          <div className="flex h-4 items-center">
            <Skeleton className="h-2.5 w-28 rounded" />
          </div>
        </div>
      </div>

      <div className="flex shrink-0 flex-col gap-2">
        <div className="flex h-5 min-w-0 items-center gap-2">
          <span className="shrink-0 text-sm font-semibold text-foreground">
            {t("achievements.level")}
          </span>
          <Skeleton className="-ml-1 h-3.5 w-4 shrink-0 rounded" />
          <Skeleton className="h-2.5 w-20 rounded" />
          <Skeleton className="ml-auto h-2.5 w-12 shrink-0 rounded" />
        </div>
        <div className="h-1.5 w-full rounded-full bg-surface-3" />
        <div className="flex h-4 items-center">
          <Skeleton className="h-2.5 w-36 rounded" />
        </div>
      </div>

      <dl className="flex min-w-0 shrink-0 flex-nowrap gap-x-6">
        {stats.map((label) => (
          <div key={label} className="flex min-w-0 flex-col-reverse gap-0.5">
            <dt className="flex min-w-0 items-center gap-1 text-xs text-muted-foreground">
              <span className="truncate">{label}</span>
            </dt>
            <dd className="flex h-7 items-center">
              <Skeleton className="h-5 w-12 rounded" />
            </dd>
          </div>
        ))}
      </dl>

      <section className="flex min-h-0 flex-1 flex-col gap-2">
        <header className="flex h-5 shrink-0 items-center gap-2">
          <h3 className="min-w-0 flex-1 truncate text-sm font-semibold text-foreground">
            {isOwner ? t("accountInfo.friends") : t("profile.mutualFriends")}
          </h3>
          <span className="shrink-0 text-xs text-faint tabular-nums">…</span>
        </header>
        <ProfilePeopleRowsSkeleton />
      </section>

      <div className="mt-auto flex shrink-0 flex-col gap-1">
        {isOwner ? (
          <>
            <div className="flex h-9 w-full min-w-0 items-center gap-2 px-2.5 text-sm">
              <span className="shrink-0 text-muted-foreground">
                {t("accounts.friendCode")}
              </span>
              <div className="flex min-w-0 flex-1 justify-end">
                <Skeleton className="h-3 w-20 rounded" />
              </div>
              <Copy className="size-4 shrink-0 text-faint" />
            </div>
            <div className="flex h-9 w-full min-w-0 items-center gap-2 px-2.5 text-sm text-muted-foreground">
              <Fingerprint className="size-4 shrink-0" />
              <span className="min-w-0 flex-1 truncate">
                {t("accounts.uuid")}
              </span>
              <Copy className="size-4 shrink-0 text-faint" />
            </div>
            <div className="flex w-full min-w-0 items-center gap-2.5 px-2.5 py-1.5">
              <Plug className="size-4 shrink-0 text-muted-foreground" />
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate text-sm text-foreground">
                  {t("connections.title")}
                </span>
                <span className="flex h-4 items-center">
                  <Skeleton className="h-2.5 w-32 rounded" />
                </span>
              </span>
              <ChevronRight className="size-4 shrink-0 text-faint" />
            </div>
          </>
        ) : (
          <Skeleton className="h-9 w-full rounded-lg" />
        )}
      </div>
    </aside>
  );
}

function ShowcaseSkeleton({ action }: { action?: ReactNode }) {
  const { t } = useTranslation();

  return (
    <Panel
      icon={Star}
      title={t("profile.showcase")}
      action={action}
      className="shrink-0"
      bodyClassName="grid grid-cols-6 gap-2 px-4 pb-4"
    >
      {Array.from({ length: 6 }, (_, index) => (
        <div
          key={index}
          className="flex min-w-0 flex-col items-center gap-1.5 rounded-lg bg-surface-1 p-2"
        >
          <Skeleton className="size-11 rounded-lg" />
          <div className="flex h-4 w-full items-center justify-center">
            <Skeleton className="h-2.5 w-3/4 rounded" />
          </div>
          <div className="flex h-4 items-center">
            <Skeleton className="h-2.5 w-6 rounded" />
          </div>
        </div>
      ))}
    </Panel>
  );
}

function MoreLinkSkeleton() {
  const { t } = useTranslation();

  return (
    <Button
      variant="ghost"
      size="xs"
      tabIndex={-1}
      aria-hidden
      className="pointer-events-none text-muted-foreground"
    >
      {t("achievements.showAll")}
      <ChevronRight />
    </Button>
  );
}

export function ChaseRowsSkeleton() {
  return (
    <div
      aria-busy
      className="flex min-h-0 flex-1 flex-col gap-1.5 overflow-hidden"
    >
      {CHASE_WIDTHS.map((width, index) => (
        <div
          key={index}
          className="flex h-14 min-w-0 shrink-0 items-center gap-2.5 rounded-lg bg-surface-1 px-2"
        >
          <Skeleton className="size-8 shrink-0 rounded-lg" />
          <div className="min-w-0 flex-1">
            <div className="flex h-5 min-w-0 items-center gap-2">
              <Skeleton className={cn("h-3 rounded", width)} />
              <Skeleton className="ml-auto h-2.5 w-6 shrink-0 rounded" />
            </div>
            <div className="mt-1 h-1 rounded-full bg-surface-3" />
            <div className="mt-0.5 flex h-4 items-center">
              <Skeleton className="h-2.5 w-24 rounded" />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

export function WorldStatsSkeleton() {
  return (
    <div aria-busy className="grid h-28 content-start gap-2">
      <div className="grid grid-cols-4 gap-1.5">
        {Array.from({ length: 4 }, (_, index) => (
          <div
            key={index}
            className="flex h-12 flex-col items-center justify-center gap-1.5 rounded-lg bg-surface-1 px-1"
          >
            <Skeleton className="h-3.5 w-10 rounded" />
            <Skeleton className="h-2 w-12 rounded" />
          </div>
        ))}
      </div>
      <div className="flex h-11 min-w-0 items-center gap-2 rounded-lg bg-surface-1 px-2">
        <Skeleton className="size-7 shrink-0 rounded-lg" />
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          <Skeleton className="h-2 w-20 rounded" />
          <Skeleton className="h-2.5 w-28 rounded" />
        </div>
        <Skeleton className="h-2.5 w-12 shrink-0 rounded" />
      </div>
    </div>
  );
}

function CategoryRowsSkeleton() {
  const { t } = useTranslation();

  return (
    <div
      className="grid min-h-0 flex-1 gap-0.5"
      style={{
        gridTemplateRows: `repeat(${CATEGORY_ORDER.length}, minmax(0, 1fr))`,
      }}
    >
      {CATEGORY_ORDER.map((category) => {
        const Icon = CATEGORY_ICON[category];

        return (
          <div
            key={category}
            className="relative flex min-h-0 min-w-0 items-center gap-2 overflow-hidden rounded-lg bg-surface-1 px-2"
          >
            <Icon className="relative size-3 shrink-0 text-faint" />
            <span className="relative min-w-0 flex-1 truncate text-xs">
              {t(`achievements.categories.${category}`)}
            </span>
            <Skeleton className="h-2.5 w-6 shrink-0 rounded" />
          </div>
        );
      })}
    </div>
  );
}

export function ProfileOverviewSkeleton({ isOwner }: { isOwner: boolean }) {
  const { t } = useTranslation();

  if (!isOwner) {
    return (
      <div aria-busy className="flex h-full min-h-0 flex-col gap-3">
        <ShowcaseSkeleton />

        <Panel
          icon={Trophy}
          title={t("profile.collection")}
          className="shrink-0"
          bodyClassName="grid grid-cols-4 gap-1.5 px-4 pb-4"
        >
          {DIFFICULTY_ORDER.map((difficulty) => (
            <div
              key={difficulty}
              className="flex h-14 min-w-0 flex-col items-center justify-center rounded-lg bg-surface-1 px-1"
            >
              <div className="flex h-6 items-center">
                <Skeleton className="h-4 w-6 rounded" />
              </div>
              <span className="w-full truncate text-center text-xs text-faint">
                {t(`achievements.difficulty.${difficulty}`)}
              </span>
            </div>
          ))}
        </Panel>

        <Panel
          icon={LayoutGrid}
          title={t("profile.categories")}
          className="min-h-0 flex-1"
          bodyClassName={PANEL_BODY}
        >
          <CategoryRowsSkeleton />
        </Panel>
      </div>
    );
  }

  return (
    <div aria-busy className="flex h-full min-h-0 flex-col gap-3">
      <ShowcaseSkeleton action={<MoreLinkSkeleton />} />

      <div className="grid min-h-0 flex-1 grid-cols-2 gap-3">
        <Panel
          icon={Target}
          title={t("profile.almostThere")}
          action={<MoreLinkSkeleton />}
          bodyClassName={PANEL_BODY}
        >
          <ChaseRowsSkeleton />
        </Panel>

        <div className="grid min-h-0 grid-rows-[auto_minmax(0,1fr)] gap-3">
          <Panel
            icon={Earth}
            title={t("profile.worldStats")}
            className="shrink-0"
            bodyClassName="px-4 pb-4"
          >
            <WorldStatsSkeleton />
          </Panel>
          <Panel
            icon={LayoutGrid}
            title={t("profile.categories")}
            bodyClassName={PANEL_BODY}
          >
            <CategoryRowsSkeleton />
          </Panel>
        </div>
      </div>
    </div>
  );
}

export function AchievementCardsSkeleton({ isOwner }: { isOwner: boolean }) {
  const { t } = useTranslation();

  return (
    <div aria-busy className="grid grid-cols-2 gap-2">
      <span className="sr-only">{t("achievements.loading")}</span>
      {Array.from({ length: 8 }, (_, index) => (
        <div
          key={index}
          className="surface-lit flex min-w-0 gap-2.5 rounded-xl bg-surface-1 p-2.5"
        >
          <Skeleton className="size-10 shrink-0 rounded-lg" />
          <div className="flex min-w-0 flex-1 flex-col justify-center gap-0.5">
            <div className="flex h-5 min-w-0 items-center gap-2">
              <Skeleton
                className={cn(
                  "h-3 rounded",
                  CARD_WIDTHS[index % CARD_WIDTHS.length],
                )}
              />
              <Skeleton className="ml-auto h-2.5 w-6 shrink-0 rounded" />
            </div>
            <div className="flex h-4 min-w-0 items-center">
              <Skeleton className="h-2.5 w-3/5 rounded" />
            </div>
            {isOwner && index % 3 !== 0 && (
              <div className="mt-1 flex h-4 items-center gap-2">
                <Skeleton className="h-1 min-w-0 flex-1 rounded-full" />
                <Skeleton className="h-2.5 w-10 shrink-0 rounded" />
              </div>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}

export function ProfileAchievementsSkeleton({ isOwner }: { isOwner: boolean }) {
  const { t } = useTranslation();

  return (
    <div aria-busy className="flex h-full min-h-0 flex-col gap-3">
      <div className="surface-lit flex shrink-0 items-center gap-3 rounded-xl bg-surface-2 px-3 py-2.5">
        <div className="flex size-11 shrink-0 items-center justify-center">
          <div className="size-10 rounded-full border-4 border-surface-3" />
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          <Skeleton className="h-3.5 w-32 rounded" />
          <Skeleton className="h-2.5 w-40 rounded" />
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          {DIFFICULTY_ORDER.map((difficulty) => (
            <div
              key={difficulty}
              className="flex h-11 min-w-16 flex-col items-center justify-center rounded-lg bg-surface-1 px-2"
            >
              <div className="flex h-5 items-center">
                <Skeleton className="h-3 w-8 rounded" />
              </div>
              <span className="text-xs whitespace-nowrap text-faint">
                {t(`achievements.difficulty.${difficulty}`)}
              </span>
            </div>
          ))}
        </div>
      </div>

      <div className="flex shrink-0 flex-col gap-2">
        <div className="flex items-center gap-2">
          <Skeleton className="h-9 min-w-0 flex-1 rounded-lg" />
          <SegmentedSkeleton
            items={ACHIEVEMENT_STATUSES.map((value) => ({
              label: t(`achievements.filter.${value}`),
            }))}
          />
          <Skeleton className="size-8 shrink-0 rounded-lg" />
        </div>

        <div className="flex min-w-0 items-center gap-2.5">
          <div
            aria-hidden
            className="flex shrink-0 items-center gap-0.5 rounded-lg bg-surface-2 p-0.5"
          >
            <span className="flex h-7 items-center gap-1.5 rounded-md bg-surface-3 px-2.5 text-xs font-medium whitespace-nowrap text-foreground">
              <LayoutGrid className="size-3.5 shrink-0" />
              {t("achievements.filter.all")}
            </span>
            {CATEGORY_ORDER.map((category) => {
              const Icon = CATEGORY_ICON[category];

              return (
                <span
                  key={category}
                  className="flex size-7 items-center justify-center text-muted-foreground"
                >
                  <Icon className="size-3.5" />
                </span>
              );
            })}
          </div>
          <Skeleton className="h-2.5 w-24 rounded" />
        </div>
      </div>

      {isOwner && (
        <div className="flex h-4 shrink-0 items-center gap-2 px-1">
          <Server className="size-3.5 shrink-0 text-faint" />
          <Skeleton className="h-2.5 w-56 rounded" />
        </div>
      )}

      <div className="-mr-1 min-h-0 flex-1 overflow-hidden pr-1">
        <AchievementCardsSkeleton isOwner={isOwner} />
      </div>
    </div>
  );
}

export function BoardRowsSkeleton() {
  return (
    <div aria-busy className="flex min-h-0 flex-col gap-1 overflow-hidden">
      {Array.from({ length: 10 }, (_, index) => (
        <div
          key={index}
          className="flex h-11 shrink-0 items-center gap-2 rounded-lg bg-surface-1 px-2"
        >
          <Skeleton className="size-6 shrink-0 rounded-full" />
          <Skeleton className="size-7 shrink-0 rounded-lg" />
          <div className="flex min-w-0 flex-1 flex-col gap-1.5">
            <Skeleton
              className={cn(
                "h-2.5 rounded",
                BOARD_WIDTHS[index % BOARD_WIDTHS.length],
              )}
            />
            <Skeleton className="h-2 w-20 rounded" />
          </div>
          <Skeleton className="h-3 w-8 shrink-0 rounded" />
        </div>
      ))}
    </div>
  );
}

function BoardPanelSkeleton({
  icon,
  title,
  hint,
  canRefresh = false,
}: {
  icon: IconComponent;
  title: string;
  hint: string;
  canRefresh?: boolean;
}) {
  return (
    <Panel
      icon={icon}
      title={title}
      action={
        <>
          <HelpHint content={hint} />
          {canRefresh && <IconSlot />}
        </>
      }
      bodyClassName="flex min-h-0 flex-col gap-2 px-4 pb-4"
    >
      <div className="-mr-1 min-h-0 flex-1 overflow-hidden pr-1">
        <BoardRowsSkeleton />
      </div>
    </Panel>
  );
}

export function ProfileLeaderboardSkeleton() {
  const { t } = useTranslation();

  return (
    <div aria-busy className="grid h-full min-h-0 grid-cols-2 gap-3">
      <BoardPanelSkeleton
        icon={Users}
        title={t("leaderboard.scope.friends")}
        hint={t("leaderboard.friendsHint")}
      />
      <BoardPanelSkeleton
        icon={Globe}
        title={t("leaderboard.scope.global")}
        hint={t("leaderboard.globalHint")}
        canRefresh
      />
    </div>
  );
}

export function ModpackRowsSkeleton() {
  return (
    <div aria-busy className="grid gap-1.5">
      {MODPACK_WIDTHS.map((width, index) => (
        <div
          key={index}
          className="flex h-14 min-w-0 items-center gap-3 rounded-lg bg-surface-1 px-2.5"
        >
          <Skeleton className="size-10 shrink-0 rounded-lg" />
          <div className="flex min-w-0 flex-1 flex-col gap-1.5">
            <Skeleton className={cn("h-3 rounded", width)} />
            <Skeleton className="h-2.5 w-40 rounded" />
          </div>
          <Skeleton className="h-2.5 w-10 shrink-0 rounded" />
          <div className="flex shrink-0 items-center gap-1">
            <Skeleton className="size-7 rounded-lg" />
            <Skeleton className="size-7 rounded-lg" />
            <Skeleton className="size-7 rounded-lg" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function ProfileModpacksSkeleton() {
  const { t } = useTranslation();

  return (
    <div aria-busy className="flex h-full min-h-0 flex-col gap-3">
      <Panel
        icon={PackageCheck}
        title={t("ownModpacks.published", { value: "—" })}
        className="shrink-0"
        bodyClassName="px-4 pb-4"
        action={
          <>
            <span className="mr-1 text-xs whitespace-nowrap text-muted-foreground tabular-nums">
              {t("ownModpacks.totalDownloads", { value: "—" })}
            </span>
            <IconSlot />
          </>
        }
      >
        <div className="-mr-1 max-h-52 min-h-0 overflow-hidden pr-1">
          <ModpackRowsSkeleton />
        </div>
      </Panel>

      <Panel
        icon={Package}
        title={t("ownModpacks.notPublished")}
        className="flex-auto"
        bodyClassName="flex min-h-0 flex-col px-4 pb-4"
        action={
          <span className="text-xs whitespace-nowrap tabular-nums text-faint">
            —
          </span>
        }
      >
        <Empty className="min-h-0 px-4 py-2">
          <EmptyDescription className="text-xs">
            {t("ownModpacks.notPublishedUnknown")}
          </EmptyDescription>
        </Empty>
      </Panel>

      <PublishingHints />
    </div>
  );
}

export function PackCardsSkeleton() {
  return (
    <div aria-busy className="grid content-start gap-1.5">
      {PACK_WIDTHS.map((width, index) => (
        <div
          key={index}
          className="flex h-16 min-w-0 items-center gap-2.5 rounded-xl bg-surface-1 px-2.5"
        >
          <Skeleton className="size-11 shrink-0 rounded-lg" />
          <div className="flex min-w-0 flex-1 flex-col gap-1.5">
            <Skeleton className={cn("h-3 rounded", width)} />
            <Skeleton className="h-2.5 w-48 rounded" />
          </div>
          <Skeleton className="h-8 w-24 shrink-0 rounded-lg" />
        </div>
      ))}
    </div>
  );
}

export function SkinCardsSkeleton() {
  return (
    <div aria-busy className={SKIN_SHELF_GRID}>
      {Array.from({ length: 10 }, (_, index) => (
        <div
          key={index}
          className="surface-lit flex min-w-0 flex-col items-center gap-1.5 rounded-xl bg-surface-1 p-2"
        >
          <div className="flex h-32 w-full items-center justify-center">
            <Skeleton className="h-28 w-14 rounded-lg" />
          </div>
          <div className="flex h-4 items-center">
            <Skeleton
              className={cn(
                "h-2.5 rounded",
                SKIN_WIDTHS[index % SKIN_WIDTHS.length],
              )}
            />
          </div>
          <div className="flex h-4 items-center">
            <Skeleton className="h-2.5 w-8 rounded" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function ThemeCardsSkeleton() {
  return (
    <div aria-busy className={THEME_SHELF_GRID}>
      {Array.from({ length: 6 }, (_, index) => (
        <GalleryCardSkeleton key={index} />
      ))}
    </div>
  );
}

function ShelfPanelSkeleton({
  icon: Icon,
  title,
  children,
}: {
  icon: IconComponent;
  title?: string;
  children: ReactNode;
}) {
  const { t } = useTranslation();

  return (
    <section
      aria-busy
      className="surface-lit flex h-full min-h-0 min-w-0 flex-1 flex-col overflow-hidden rounded-xl bg-surface-2"
    >
      <header className="flex h-10 shrink-0 items-center gap-2 px-4">
        <Icon className="size-4 shrink-0 text-muted-foreground" />
        {title ? (
          <PanelTitle>{title}</PanelTitle>
        ) : (
          <Skeleton className="h-3.5 w-44 rounded" />
        )}
        <span className="ml-auto shrink-0 text-xs whitespace-nowrap text-muted-foreground tabular-nums">
          {t("ownModpacks.totalDownloads", { value: "—" })}
        </span>
      </header>
      <div className="flex min-h-0 flex-1 flex-col px-4 pb-4">
        <div className="-mr-1 min-h-0 flex-1 overflow-hidden pr-1">
          {children}
        </div>
      </div>
    </section>
  );
}

export function ProfilePublicModpacksSkeleton() {
  return (
    <div aria-busy className="flex h-full min-h-0 flex-col gap-3">
      <ShelfPanelSkeleton icon={Boxes}>
        <PackCardsSkeleton />
      </ShelfPanelSkeleton>

      <InstallHints />
    </div>
  );
}

export function ProfileSectionSkeleton({
  section,
  isOwner,
}: {
  section: ProfileSection;
  isOwner: boolean;
}) {
  const { t } = useTranslation();

  if (section === "achievements") {
    return <ProfileAchievementsSkeleton isOwner={isOwner} />;
  }
  if (section === "leaderboard") return <ProfileLeaderboardSkeleton />;
  if (section === "modpacks") {
    return isOwner ? (
      <ProfileModpacksSkeleton />
    ) : (
      <ProfilePublicModpacksSkeleton />
    );
  }
  if (section === "skins") {
    return (
      <ShelfPanelSkeleton
        icon={Shirt}
        title={isOwner ? t("profile.ownSkins") : undefined}
      >
        <SkinCardsSkeleton />
      </ShelfPanelSkeleton>
    );
  }
  if (section === "themes") {
    return (
      <ShelfPanelSkeleton
        icon={Palette}
        title={isOwner ? t("profile.ownThemes") : undefined}
      >
        <ThemeCardsSkeleton />
      </ShelfPanelSkeleton>
    );
  }
  return <ProfileOverviewSkeleton isOwner={isOwner} />;
}

export function ProfileSkeleton({
  isOwner,
  section,
  onBack,
  onSectionChange,
}: {
  isOwner: boolean;
  section: ProfileSection;
  onBack?: () => void;
  onSectionChange?: (section: ProfileSection) => void;
}) {
  const { t } = useTranslation();
  const tabs = profileTabs(isOwner);
  const visible = tabs.includes(section) ? section : null;

  return (
    <div aria-busy className="flex h-full min-h-0 flex-col gap-3">
      <PageHeader
        title={t("shell.nav.profile")}
        onBack={onBack}
        actions={
          isOwner ? (
            <>
              <Skeleton className="h-8 w-28 rounded-lg" />
              <Skeleton className="h-8 w-24 rounded-lg" />
              <Skeleton className="h-8 w-28 rounded-lg" />
            </>
          ) : (
            <>
              <Skeleton className="h-8 w-24 rounded-lg" />
              <Skeleton className="h-8 w-24 rounded-lg" />
            </>
          )
        }
      />

      <div className="flex min-h-0 flex-1 gap-4">
        <ProfileIdentityRailSkeleton isOwner={isOwner} />

        <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-3">
          {tabs.length > 1 && (
            <Tabs
              value={visible ?? "overview"}
              onValueChange={(value) =>
                onSectionChange?.(
                  value === "overview" ? null : (value as ProfileSection),
                )
              }
              className="shrink-0 gap-0 border-b border-border"
            >
              <TabsList
                variant="line"
                aria-label={t("shell.nav.profile")}
                className="h-10 gap-0 p-0"
              >
                {tabs.map((tab) => (
                  <TabsTrigger
                    key={tab ?? "overview"}
                    value={tab ?? "overview"}
                  >
                    {t(PROFILE_TAB_LABEL[tab ?? "overview"])}
                  </TabsTrigger>
                ))}
              </TabsList>
            </Tabs>
          )}

          <div className="min-h-0 flex-1">
            <ProfileSectionSkeleton section={visible} isOwner={isOwner} />
          </div>
        </div>
      </div>
    </div>
  );
}
