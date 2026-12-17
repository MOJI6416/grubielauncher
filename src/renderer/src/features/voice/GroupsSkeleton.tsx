import { useTranslation } from "react-i18next";
import { Headphones } from "@/components/icons";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { cn } from "@/lib/utils";

const NAME_WIDTHS = ["w-28", "w-20", "w-32", "w-24", "w-16"];

export function GroupsListSkeleton() {
  return (
    <div aria-busy className="flex h-full min-h-0 flex-col gap-2">
      <div className="flex min-h-0 flex-1 flex-col gap-0.5 overflow-hidden">
        {NAME_WIDTHS.map((width, index) => (
          <div
            key={index}
            className="flex h-13 shrink-0 items-center gap-2 pr-1.5 pl-2"
          >
            <div className="flex min-w-0 flex-1 items-center gap-2.5">
              <Skeleton className="size-9 shrink-0 rounded-lg" />
              <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                <Skeleton className={cn("h-3 rounded", width)} />
                <Skeleton className="h-2.5 w-8 rounded" />
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-0.5">
              <Skeleton className="size-7 rounded-lg" />
              <div className="flex size-7 items-center justify-center">
                <Skeleton className="size-3.5 rounded" />
              </div>
            </div>
          </div>
        ))}
      </div>

      <div className="flex shrink-0 items-center gap-1.5 border-t border-border pt-2">
        <Skeleton className="h-8 min-w-0 flex-1 rounded-lg" />
        <Skeleton className="h-8 min-w-0 flex-1 rounded-lg" />
      </div>
    </div>
  );
}

export function GroupsPickEmpty() {
  const { t } = useTranslation();

  return (
    <Empty className="surface-lit min-h-0 flex-1 rounded-xl bg-surface-2">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <Headphones />
        </EmptyMedia>
        <EmptyTitle>{t("friends.pickGroup")}</EmptyTitle>
        <EmptyDescription>{t("friends.pickGroupHint")}</EmptyDescription>
      </EmptyHeader>
    </Empty>
  );
}
