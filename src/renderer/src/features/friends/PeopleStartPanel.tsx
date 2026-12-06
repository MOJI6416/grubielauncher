import { useMemo } from "react";
import type { TFunction } from "i18next";
import {
  ChevronRight,
  CircleAlert,
  Globe,
  MapPin,
  PlugZap,
  RotateCw,
  UserPlus,
  Users,
  Headphones,
  Gamepad2,
} from "@/components/icons";
import { Button } from "@/components/ui/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { cn } from "@/lib/utils";
import type { Version } from "@renderer/classes/Version";
import { Hint } from "@renderer/components/Hint";
import { ListSkeleton } from "@renderer/components/ListSkeleton";
import { Panel } from "@renderer/components/layout/Panel";
import { useRedact } from "@renderer/features/streamer/streamerMode";
import { maskValue } from "@renderer/features/streamer/redact";
import type { GroupListEntry } from "@renderer/features/voice/groupList";
import { VoiceRoomRow } from "@renderer/features/voice/VoiceRooms";
import type { FriendEntry } from "./friendsList";
import { formatBadge, friendPlaces, type FriendPlace } from "./peopleHub";
import { joinBlockReason } from "./presence";
import { FriendHeads } from "./ServerFriends";

interface PeopleStartPanelProps {
  entries: FriendEntry[];
  hasFriends: boolean;
  isSignedOut: boolean;
  isLoading: boolean;
  listError?: string | null;
  onReloadFriends: () => void;
  onSignIn: () => void;
  isGameRunning: boolean;
  versionsByShareCode: Map<string, Version>;
  voiceRooms: GroupListEntry[];
  requestCount: number;
  onOpenRequests: () => void;
  onAddFriend: () => void;
  t: TFunction;
}

const EMPTY = "surface-lit min-h-0 flex-1 rounded-xl bg-surface-2";

function PlaceRow({
  place,
  isGameRunning,
  versionsByShareCode,
  t,
}: {
  place: FriendPlace;
  isGameRunning: boolean;
  versionsByShareCode: Map<string, Version>;
  t: TFunction;
}) {
  const redact = useRedact();
  const presence = place.lead.presence;
  const versionName = presence.versionName || t("friends.hub.theirBuild");
  const blocked = joinBlockReason(presence, isGameRunning);
  const installed = presence.joinVersionCode
    ? versionsByShareCode.get(presence.joinVersionCode)
    : undefined;
  const title =
    place.kind === "server"
      ? redact.active
        ? maskValue(place.address)
        : place.address
      : t("friends.hub.worldOf", { nickname: place.hostNickname });
  const status = blocked
    ? place.kind === "server" && blocked !== "singleplayer"
      ? t(`friends.here.${blocked}`)
      : t(`friends.joinReasonShort.${blocked}`)
    : installed
      ? t("friends.hub.ready", { name: installed.version.name })
      : t("friends.hub.download", { name: versionName });

  return (
    <div className="flex h-13 min-w-0 items-center gap-3 rounded-xl px-2">
      <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-surface-3 text-muted-foreground">
        {place.kind === "server" ? (
          <Globe className="size-4" />
        ) : (
          <MapPin className="size-4" />
        )}
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <Hint content={title} variant="text" truncatedOnly>
          <span className="min-w-0 truncate text-sm font-medium text-foreground">
            {title}
          </span>
        </Hint>
        <Hint content={status} variant="text" truncatedOnly>
          <span
            className={cn(
              "min-w-0 truncate text-xs",
              blocked ? "text-faint" : "text-muted-foreground",
            )}
          >
            {status}
          </span>
        </Hint>
      </span>
      <FriendHeads friends={place.entries.map((entry) => entry.friend)} />
    </div>
  );
}

export function PeopleStartPanel({
  entries,
  hasFriends,
  isSignedOut,
  isLoading,
  listError,
  onReloadFriends,
  onSignIn,
  isGameRunning,
  versionsByShareCode,
  voiceRooms,
  requestCount,
  onOpenRequests,
  onAddFriend,
  t,
}: PeopleStartPanelProps) {
  const places = useMemo(() => friendPlaces(entries), [entries]);
  const hasActivity = places.length > 0 || voiceRooms.length > 0;
  const reasonOf = (errorCode: string) => {
    const key = `friends.operationErrors.${errorCode}`;
    const text = t(key);
    return text === key ? t("friends.operationErrors.unknown") : text;
  };

  if (isSignedOut && !hasFriends) {
    return (
      <Empty className={EMPTY}>
        <EmptyHeader>
          <EmptyMedia variant="icon" className="text-warning">
            <PlugZap />
          </EmptyMedia>
          <EmptyTitle>{t("friends.sessionLost")}</EmptyTitle>
          <EmptyDescription>{t("friends.sessionLostHint")}</EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <Button variant="outline" onClick={onSignIn}>
            {t("accounts.signIn")}
          </Button>
        </EmptyContent>
      </Empty>
    );
  }

  if (listError && !hasFriends) {
    return (
      <Empty className={EMPTY}>
        <EmptyHeader>
          <EmptyMedia variant="icon" className="text-warning">
            <CircleAlert />
          </EmptyMedia>
          <EmptyTitle>{t("friends.listLoadError")}</EmptyTitle>
          <EmptyDescription>{reasonOf(listError)}</EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <Button variant="outline" onClick={onReloadFriends}>
            <RotateCw />
            {t("common.retry")}
          </Button>
        </EmptyContent>
      </Empty>
    );
  }

  const requestsLink =
    requestCount > 0 ? (
      <Button
        size="sm"
        variant="ghost"
        className="text-muted-foreground"
        onClick={onOpenRequests}
      >
        {t("friends.hub.requests")}
        <span className="rounded-full bg-info/15 px-1.5 text-xs text-info tabular-nums">
          {formatBadge(requestCount)}
        </span>
        <ChevronRight />
      </Button>
    ) : null;

  if (!isLoading && !hasFriends) {
    return (
      <Panel className="flex-1" action={requestsLink}>
        <Empty className="h-full">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <Users />
            </EmptyMedia>
            <EmptyTitle>{t("friends.noFriends")}</EmptyTitle>
            <EmptyDescription>{t("friends.noFriendsHint")}</EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button variant="outline" onClick={onAddFriend}>
              <UserPlus />
              {t("friends.addFriend")}
            </Button>
          </EmptyContent>
        </Empty>
      </Panel>
    );
  }

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-4">
      {requestsLink && (
        <div className="-mb-2 flex shrink-0 justify-end">{requestsLink}</div>
      )}

      {isLoading && !hasActivity ? (
        <Panel className="flex-1" bodyClassName="p-2">
          <ListSkeleton rows={4} rowClassName="h-13" iconClassName="size-9 rounded-lg" />
        </Panel>
      ) : !hasActivity ? (
        <Empty className={EMPTY}>
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <Users />
            </EmptyMedia>
            <EmptyTitle>{t("friends.hub.quietTitle")}</EmptyTitle>
            <EmptyDescription>{t("friends.hub.quietHint")}</EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <>
          {places.length > 0 && (
            <Panel
              icon={Gamepad2}
              title={t("friends.hub.places")}
              className="min-h-0 shrink"
              bodyClassName="overflow-y-auto px-2 pb-2"
            >
              {places.map((place) => (
                <PlaceRow
                  key={place.key}
                  place={place}
                  isGameRunning={isGameRunning}
                  versionsByShareCode={versionsByShareCode}
                  t={t}
                />
              ))}
            </Panel>
          )}

          {voiceRooms.length > 0 && (
            <Panel
              icon={Headphones}
              title={t("friends.hub.voice")}
              className="min-h-0 shrink"
              bodyClassName="overflow-y-auto px-2 pb-2"
            >
              {voiceRooms.map((entry) => (
                <VoiceRoomRow key={entry.group._id} entry={entry} t={t} />
              ))}
            </Panel>
          )}
        </>
      )}
    </div>
  );
}
