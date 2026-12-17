import { useTranslation } from "react-i18next";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { Panel } from "@renderer/components/layout/Panel";
import { SegmentedSkeleton } from "@renderer/components/SegmentedSkeleton";
import type { FriendFilter } from "./friendsList";

export const FRIEND_FILTERS: FriendFilter[] = ["all", "online", "unread"];

export const FRIEND_FILTER_LABEL: Record<FriendFilter, string> = {
  all: "friends.filterAll",
  online: "friends.filterOnline",
  unread: "friends.filterUnread",
};

const NAME_WIDTHS = ["w-24", "w-20", "w-28", "w-16", "w-24", "w-20", "w-28"];
const STATUS_WIDTHS = ["w-32", "w-20", "w-24", "w-36", "w-16", "w-28", "w-24"];

function PersonRowSkeleton({ index }: { index: number }) {
  return (
    <div className="flex h-13 shrink-0 items-center gap-3 px-2">
      <Skeleton className="size-9 shrink-0 rounded-lg" />
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <Skeleton
          className={cn("h-3 rounded", NAME_WIDTHS[index % NAME_WIDTHS.length])}
        />
        <Skeleton
          className={cn(
            "h-2.5 rounded",
            STATUS_WIDTHS[index % STATUS_WIDTHS.length],
          )}
        />
      </div>
    </div>
  );
}

export function FriendsListSkeleton({
  filter = "all",
}: {
  filter?: FriendFilter;
}) {
  const { t } = useTranslation();

  return (
    <Panel
      aria-busy
      className="w-[300px] shrink-0"
      bodyClassName="flex flex-col gap-2 p-2"
    >
      <Skeleton className="h-8 w-full shrink-0 rounded-lg" />

      <div className="flex shrink-0 items-center justify-between gap-1">
        <SegmentedSkeleton
          items={FRIEND_FILTERS.map((value) => ({
            label: t(FRIEND_FILTER_LABEL[value]),
          }))}
          active={FRIEND_FILTERS.indexOf(filter)}
          className="min-w-0 shrink"
        />
        <Skeleton className="size-8 shrink-0 rounded-lg" />
      </div>

      <div className="flex min-h-0 flex-1 flex-col overflow-hidden px-0.5">
        {[3, 4].map((count, group) => (
          <div key={group} className="flex shrink-0 flex-col">
            <div className="flex h-7 shrink-0 items-center gap-1.5 px-2">
              <Skeleton className="h-2.5 w-16 rounded" />
              <Skeleton className="h-2.5 w-3 rounded" />
            </div>
            {Array.from({ length: count }, (_, index) => (
              <PersonRowSkeleton key={index} index={group * 3 + index} />
            ))}
          </div>
        ))}
      </div>
    </Panel>
  );
}

const PLACE_WIDTHS = ["w-40", "w-28", "w-36"];

export function PeopleStartSkeleton() {
  return (
    <div aria-busy className="flex min-h-0 min-w-0 flex-1 flex-col gap-4">
      <section className="surface-lit flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden rounded-xl bg-surface-2">
        <header className="flex h-10 shrink-0 items-center gap-2 px-4">
          <Skeleton className="size-4 shrink-0 rounded" />
          <Skeleton className="h-3.5 w-32 rounded" />
        </header>
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden px-2 pb-2">
          {PLACE_WIDTHS.map((width, index) => (
            <div
              key={index}
              className="flex h-13 shrink-0 items-center gap-3 px-2"
            >
              <Skeleton className="size-9 shrink-0 rounded-lg" />
              <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                <Skeleton className={cn("h-3 rounded", width)} />
                <Skeleton className="h-2.5 w-24 rounded" />
              </div>
              <Skeleton className="h-4.5 w-10 shrink-0 rounded-md" />
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

export function RequestsSkeleton() {
  return (
    <Panel aria-busy className="flex-1" bodyClassName="flex flex-col p-2">
      <div className="flex h-7 shrink-0 items-center gap-1.5 px-2">
        <Skeleton className="h-2.5 w-24 rounded" />
        <Skeleton className="h-2.5 w-3 rounded" />
      </div>
      {Array.from({ length: 3 }, (_, index) => (
        <div key={index} className="flex h-13 shrink-0 items-center gap-1 pr-2">
          <div className="flex min-w-0 flex-1 items-center gap-3 pl-2">
            <Skeleton className="size-9 shrink-0 rounded-lg" />
            <div className="flex min-w-0 flex-1 flex-col gap-1.5">
              <Skeleton
                className={cn(
                  "h-3 rounded",
                  NAME_WIDTHS[index % NAME_WIDTHS.length],
                )}
              />
              <Skeleton className="h-2.5 w-36 rounded" />
            </div>
          </div>
          <Skeleton className="size-8 shrink-0 rounded-lg" />
          <Skeleton className="size-8 shrink-0 rounded-lg" />
        </div>
      ))}
    </Panel>
  );
}
