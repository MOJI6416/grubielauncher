import { useTranslation } from "react-i18next";
import { DoorOpen, Send } from "@/components/icons";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { Panel } from "@renderer/components/layout/Panel";
import { PageHeader } from "@renderer/components/layout/PageHeader";
import { SegmentedSkeleton } from "@renderer/components/SegmentedSkeleton";
import { navigate } from "@renderer/navigation/navigate";
import type { PeopleSection } from "@renderer/navigation/routes";
import {
  FriendsListSkeleton,
  PeopleStartSkeleton,
  RequestsSkeleton,
} from "@renderer/features/friends/FriendsSkeleton";
import { ChatSkeleton } from "@renderer/features/friends/ChatSkeleton";
import { loadPeoplePrefs } from "@renderer/features/friends/peoplePrefs";
import {
  GroupsListSkeleton,
  GroupsPickEmpty,
} from "@renderer/features/voice/GroupsSkeleton";
import { PeopleTabBar, peopleTabs } from "./PeopleTabBar";

const SHARE_STEPS = ["w-10", "w-12", "w-10", "w-12"];
const INVITE_WIDTHS = ["w-24", "w-32", "w-20", "w-28", "w-24"];

export function TogetherSkeleton() {
  const { t } = useTranslation();

  return (
    <div aria-busy className="flex min-h-0 min-w-0 flex-1 gap-4">
      <div className="flex min-h-0 w-[400px] shrink-0 flex-col gap-4">
        <Panel className="shrink-0" bodyClassName="flex flex-col gap-3 pb-3">
          <div className="grid gap-2.5 px-4 pt-3 pb-3.5">
            <div className="flex h-5 min-w-0 items-center gap-2">
              <Skeleton className="size-2 shrink-0 rounded-full" />
              <Skeleton className="h-3.5 w-40 rounded" />
            </div>
            <div className="grid min-h-8 content-center gap-1.5">
              <Skeleton className="h-2.5 w-full rounded" />
              <Skeleton className="h-2.5 w-3/5 rounded" />
            </div>
            <div className="flex items-start">
              {SHARE_STEPS.map((width, index) => (
                <div
                  key={index}
                  className="flex min-w-0 flex-1 flex-col items-center gap-1"
                >
                  <div className="flex h-3 w-full items-center">
                    <span
                      className={cn(
                        "h-px flex-1",
                        index === 0 ? "bg-transparent" : "bg-border",
                      )}
                    />
                    <span className="size-2 shrink-0 rounded-full bg-border" />
                    <span
                      className={cn(
                        "h-px flex-1",
                        index === SHARE_STEPS.length - 1
                          ? "bg-transparent"
                          : "bg-border",
                      )}
                    />
                  </div>
                  <div className="flex h-3 items-center">
                    <Skeleton className={cn("h-2 rounded", width)} />
                  </div>
                </div>
              ))}
            </div>
          </div>
          <div className="mx-3">
            <Skeleton className="h-9 w-full rounded-lg" />
          </div>
        </Panel>

        <Panel
          icon={DoorOpen}
          title={t("share.panel.access.title")}
          className="min-h-0 shrink"
          bodyClassName="flex flex-col gap-2 overflow-hidden px-4 pb-3"
        >
          <SegmentedSkeleton
            stretch
            active={-1}
            items={[
              { label: t("share.panel.access.friends") },
              { label: t("share.panel.access.invite") },
              { label: t("share.panel.access.publicShort") },
            ]}
          />
          <div className="flex h-4 items-center">
            <Skeleton className="h-2.5 w-4/5 rounded" />
          </div>
          <div className="flex h-8 items-center gap-2">
            <span className="min-w-0 flex-1 truncate text-xs text-muted-foreground">
              {t("share.panel.seats.title")}
            </span>
            <Skeleton className="h-8 w-28 shrink-0 rounded-lg" />
          </div>
        </Panel>
      </div>

      <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-4">
        <Panel
          icon={Send}
          title={t("share.panel.invite.title")}
          action={<Skeleton className="h-2.5 w-4 rounded" />}
          className="min-h-0 flex-1"
          bodyClassName="flex flex-col gap-1 overflow-hidden px-2 pb-2"
        >
          <div className="grid gap-0.5">
            {INVITE_WIDTHS.map((width, index) => (
              <div
                key={index}
                className="flex h-9 items-center gap-2.5 rounded-lg px-1"
              >
                <Skeleton className="size-6 shrink-0 rounded-lg" />
                <Skeleton className={cn("h-3 rounded", width)} />
                <Skeleton className="ml-auto h-8 w-24 shrink-0 rounded-lg" />
              </div>
            ))}
          </div>
        </Panel>
      </div>
    </div>
  );
}

function PeopleBodySkeleton({
  section,
  peerId,
}: {
  section: PeopleSection;
  peerId?: string;
}) {
  if (section === "together") return <TogetherSkeleton />;

  if (section === "requests") return <RequestsSkeleton />;

  if (section === "groups") {
    return (
      <>
        <Panel
          aria-busy
          className="w-[300px] shrink-0"
          bodyClassName="flex flex-col p-2"
        >
          <GroupsListSkeleton />
        </Panel>
        <GroupsPickEmpty />
      </>
    );
  }

  return (
    <>
      <FriendsListSkeleton filter={loadPeoplePrefs().filter} />
      {peerId ? <ChatSkeleton /> : <PeopleStartSkeleton />}
    </>
  );
}

export function PeopleSkeleton({
  section = "friends",
  peerId,
}: {
  section?: PeopleSection;
  peerId?: string;
}) {
  const { t } = useTranslation();

  return (
    <section aria-busy className="flex h-full min-h-0 flex-col gap-4">
      <div className="flex shrink-0 flex-col gap-1">
        <PageHeader
          title={t("shell.nav.people")}
          meta={
            <span className="flex items-center gap-2">
              <Skeleton className="size-1.5 shrink-0 rounded-full" />
              <Skeleton className="h-3 w-16 rounded" />
            </span>
          }
          actions={<Skeleton className="h-8 w-32 rounded-lg" />}
        />
        <PeopleTabBar
          tabs={peopleTabs(t)}
          active={section}
          label={t("shell.nav.people")}
          onSelect={(next) => navigate({ name: "people", section: next })}
        />
      </div>

      <div className="flex min-h-0 flex-1 gap-4">
        <PeopleBodySkeleton section={section} peerId={peerId} />
      </div>
    </section>
  );
}
