import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { useAtomValue, useSetAtom } from "jotai";
import {
  hasProviderLogo,
  ProviderIcon as ProviderLogo,
  providerName,
} from "@renderer/features/accounts/ProviderMark";
import {
  Copy,
  Fingerprint,
  Heart,
  MessageSquare,
  Trophy,
  UserPlus,
  UserRoundCheck,
} from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Hint } from "@renderer/components/Hint";
import { StatGroup } from "@renderer/components/layout/StatGroup";
import { formatNumber } from "@renderer/utilities/numbers";
import { IUser } from "@/types/IUser";
import {
  authDataAtom,
  friendRequestsAtom,
  friendsAtom,
  isFriendsConnectedAtom,
  pendingFriendRequestAtom,
} from "@renderer/stores/atoms";
import {
  AccountHead,
  PlayerHead,
} from "@renderer/features/accounts/AccountHead";
import { navigate } from "@renderer/navigation/navigate";
import {
  levelInfo,
  levelTier,
  resolveAchievementPoints,
} from "@renderer/utilities/achievements";
import { formatDay, formatRelative } from "@renderer/utilities/date";
import { ProfileConnections } from "./ProfileConnections";
import { playedHours } from "./profileMetrics";
import { profileRelation } from "./profileRelation";
import { useMutualFriends } from "./useProfileData";
import { copyWithFeedback } from "@renderer/utilities/copyFeedback";
import { useRedact } from "@renderer/features/streamer/streamerMode";
import { openAddFriend } from "@renderer/features/friends/AddFriend";

interface PeopleEntry {
  id: string;
  nickname: string;
  platform: IUser["platform"] | null;
  uuid: string | null;
  headUrl: string | null;
}

function peopleEntry(value: unknown): PeopleEntry | null {
  if (!value || typeof value !== "object") return null;

  const user = value as Partial<IUser>;
  if (!user._id || !user.nickname) return null;

  return {
    id: user._id,
    nickname: user.nickname,
    platform: user.platform ?? null,
    uuid: user.uuid ?? null,
    headUrl: null,
  };
}

function ProviderIcon({ platform }: { platform: IUser["platform"] }) {
  if (!hasProviderLogo(platform)) return null;
  return <ProviderLogo type={platform} size={14} />;
}

export function ProfileIdentityRail({
  user,
  isOwner,
  unlockedCount,
  totalCount,
  points: pointsOverride,
  rank,
  accessToken,
}: {
  user: IUser;
  isOwner: boolean;
  unlockedCount: number;
  totalCount: number;
  points?: number;
  rank?: number | null;
  accessToken?: string;
}) {
  const { t } = useTranslation();
  const redact = useRedact();
  const friends = useAtomValue(friendsAtom);
  const requests = useAtomValue(friendRequestsAtom);
  const authData = useAtomValue(authDataAtom);
  const isFriendsConnected = useAtomValue(isFriendsConnectedAtom);
  const setPendingFriendRequest = useSetAtom(pendingFriendRequestAtom);

  const points =
    pointsOverride ??
    resolveAchievementPoints(user.achievementPoints, user.achievements ?? []);
  const level = levelInfo(points);
  const tier = levelTier(level.level);
  const toNext = Math.max(0, level.levelSpan - level.intoLevel);

  const relation = useMemo(
    () =>
      profileRelation({
        userId: user._id,
        ownId: authData?.sub,
        friendIds: friends.map((friend) => friend.user._id),
        requests: requests.map((request) => ({
          type: request.type,
          userId: request.user?._id ?? "",
        })),
      }),
    [user._id, authData?.sub, friends, requests],
  );

  const friendEntry = useMemo(
    () => friends.find((friend) => friend.user._id === user._id) ?? null,
    [friends, user._id],
  );

  const mutual = useMutualFriends(isOwner ? null : user._id);

  const people = useMemo(() => {
    if (!isOwner) {
      return (mutual.data?.items ?? []).map((entry) => ({
        id: entry.id,
        nickname: entry.nickname,
        platform: entry.platform ?? null,
        uuid: entry.uuid ?? null,
        headUrl: entry.headUrl ?? null,
      }));
    }

    return friends
      .map((friend) => friend.user)
      .filter((entry): entry is IUser => Boolean(entry?._id))
      .map(peopleEntry)
      .filter((entry): entry is PeopleEntry => entry !== null);
  }, [isOwner, mutual.data, friends]);

  const onlineIds = useMemo(
    () =>
      new Set(
        friends
          .filter((friend) => friend.isOnline)
          .map((friend) => friend.user._id),
      ),
    [friends],
  );

  const registered = formatDay(new Date(user.createdAt));
  const lastActive = friendEntry
    ? formatRelative(new Date(friendEntry.user.lastActive))
    : "";

  const copy = async (value: string) => {
    await copyWithFeedback(value);
  };

  const stats = [
    {
      id: "playTime",
      label: t("accountInfo.playTime"),
      value: t("profile.hoursShort", {
        hours: formatNumber(playedHours(user.playTime)),
      }),
    },
    {
      id: "achievements",
      label: t("achievements.title"),
      value: `${formatNumber(unlockedCount)}/${formatNumber(totalCount)}`,
    },
    ...(isOwner
      ? []
      : [
          {
            id: "friends",
            label: t("accountInfo.friends"),
            value: formatNumber(user.friends?.length ?? 0),
          },
        ]),
  ];

  return (
    <aside className="surface-lit flex w-72 shrink-0 flex-col gap-5 overflow-hidden rounded-xl bg-surface-2 p-4">
      <div className="flex shrink-0 flex-col items-center gap-3">
        <AccountHead
          account={{
            type: user.platform,
            nickname: user.nickname,
            id: user._id,
            uuid: user.uuid,
          }}
          size={88}
          className="rounded-xl"
        />

        <div className="flex w-full min-w-0 flex-col items-center gap-1">
          <div className="flex w-full min-w-0 items-center justify-center gap-1.5">
            <Hint content={user.nickname} variant="text" truncatedOnly>
              <h2 className="truncate text-xl font-semibold text-foreground">
                {user.nickname}
              </h2>
            </Hint>
            {isOwner ? (
              <Hint content={t("profile.openAccounts")}>
                <button
                  type="button"
                  onClick={() => navigate({ name: "accounts" })}
                  aria-label={t("profile.openAccounts")}
                  className="inline-flex size-6 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-row-hover hover:text-foreground"
                >
                  <ProviderIcon platform={user.platform} />
                </button>
              </Hint>
            ) : (
              <Hint content={providerName(user.platform, t)}>
                <span
                  className="inline-flex size-6 shrink-0 items-center justify-center rounded-md text-muted-foreground"
                  aria-label={providerName(user.platform, t)}
                >
                  <ProviderIcon platform={user.platform} />
                </span>
              </Hint>
            )}
            {user.isDonor && (
              <Hint content={t("donor.badge")}>
                <span
                  className="inline-flex size-6 shrink-0 items-center justify-center rounded-md text-primary"
                  aria-label={t("donor.badge")}
                >
                  <Heart className="size-4 fill-current" />
                </span>
              </Hint>
            )}
          </div>

          {registered && (
            <Hint content={`${t("accountInfo.registered")}: ${registered}`}>
              <p className="max-w-full truncate text-xs text-faint">
                {t("profile.memberSince", { date: registered })}
              </p>
            </Hint>
          )}
        </div>
      </div>

      <div className="flex shrink-0 flex-col gap-2">
        <div className="flex min-w-0 items-baseline gap-2">
          <span className="shrink-0 text-sm font-semibold text-foreground">
            {t("achievements.level")} {level.level}
          </span>
          <Hint
            content={t(`achievements.tiers.${tier.key}`)}
            variant="text"
            truncatedOnly
          >
            <span className="min-w-0 flex-1 truncate text-xs text-muted-foreground">
              {t(`achievements.tiers.${tier.key}`)}
            </span>
          </Hint>
          {typeof rank === "number" ? (
            <Hint content={t("profile.globalRank")}>
              <span className="flex shrink-0 items-center gap-1 text-xs whitespace-nowrap text-muted-foreground tabular-nums">
                <Trophy className="size-3.5 text-faint" />#{formatNumber(rank)}
              </span>
            </Hint>
          ) : (
            <span className="shrink-0 text-xs whitespace-nowrap text-faint tabular-nums">
              {formatNumber(level.intoLevel)}/{formatNumber(level.levelSpan)}
            </span>
          )}
        </div>
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-3">
          <div
            className="h-full rounded-full bg-info transition-[width] duration-500"
            style={{ width: `${Math.round(level.ratio * 100)}%` }}
          />
        </div>
        <Hint
          content={t("profile.pointsToNext", {
            points: formatNumber(toNext),
            level: level.nextLevel,
          })}
          variant="text"
          truncatedOnly
        >
          <p className="truncate text-xs text-faint">
            {t("profile.pointsToNext", {
              points: formatNumber(toNext),
              level: level.nextLevel,
            })}
          </p>
        </Hint>
      </div>

      <StatGroup items={stats} className="shrink-0 flex-nowrap gap-x-6" />

      {!isOwner && relation === "friend" && (
        <PresenceRow
          isOnline={friendEntry?.isOnline === true}
          activity={friendEntry?.versionName ?? ""}
          lastActive={lastActive}
          registered={registered}
        />
      )}

      <PeopleBlock
        title={isOwner ? t("accountInfo.friends") : t("profile.mutualFriends")}
        empty={
          isOwner
            ? isFriendsConnected
              ? t("friends.noFriends")
              : t("app.backendUnavailable")
            : mutual.isError || (!mutual.isPending && !mutual.data)
              ? t("app.backendUnavailable")
              : t("profile.mutualFriendsEmpty")
        }
        emptyAction={
          isOwner && isFriendsConnected ? (
            <Button
              variant="outline"
              size="sm"
              onClick={() => navigate({ name: "people", section: "friends" })}
            >
              <UserPlus />
              {t("friends.addFriend")}
            </Button>
          ) : undefined
        }
        entries={people}
        onlineIds={onlineIds}
        isLoading={
          !isOwner && mutual.isPending && mutual.fetchStatus !== "idle"
        }
      />

      <div className="mt-auto flex shrink-0 flex-col gap-1">
        {!isOwner && relation !== "self" && (
          <RelationAction
            relation={relation}
            isConnected={isFriendsConnected}
            userId={user._id}
            onRequest={(id) => {
              setPendingFriendRequest(id);
              navigate({ name: "people", section: "requests" });
            }}
          />
        )}

        {isOwner && user.friendCode && (
          <Hint content={t("friends.friendCodeDescription")}>
            <button
              type="button"
              onClick={() => void copy(user.friendCode ?? "")}
              className="flex h-9 w-full min-w-0 items-center gap-2 rounded-lg px-2.5 text-sm transition-colors hover:bg-row-hover"
            >
              <span className="shrink-0 text-muted-foreground">
                {t("accounts.friendCode")}
              </span>
              <span className="min-w-0 flex-1 truncate text-right font-mono text-foreground">
                {redact.value(user.friendCode)}
              </span>
              <Copy className="size-4 shrink-0 text-faint" />
            </button>
          </Hint>
        )}

        {isOwner && user.uuid && (
          <Hint content={t("profile.copyUuid", { uuid: user.uuid })}>
            <button
              type="button"
              onClick={() => void copy(user.uuid)}
              className="flex h-9 w-full min-w-0 items-center gap-2 rounded-lg px-2.5 text-sm text-muted-foreground transition-colors hover:bg-row-hover hover:text-foreground"
            >
              <Fingerprint className="size-4 shrink-0" />
              <span className="min-w-0 flex-1 truncate text-left">
                {t("accounts.uuid")}
              </span>
              <Copy className="size-4 shrink-0 text-faint" />
            </button>
          </Hint>
        )}

        <ProfileConnections
          user={user}
          isOwner={isOwner}
          accessToken={accessToken}
        />
      </div>
    </aside>
  );
}

function PresenceRow({
  isOnline,
  activity,
  lastActive,
  registered,
}: {
  isOnline: boolean;
  activity: string;
  lastActive: string;
  registered: string;
}) {
  const { t } = useTranslation();

  const online = isOnline;
  const primary = online
    ? activity
      ? t("voiceCall.peerPlaying", { version: activity })
      : t("friends.online")
    : t("friends.offline");
  const secondary = online ? "" : lastActive;

  return (
    <div className="flex h-9 min-w-0 shrink-0 items-center gap-2 rounded-lg bg-surface-3 px-2.5">
      <span
        className={`size-2 shrink-0 rounded-full ${
          online ? "bg-success" : "bg-muted-foreground/40"
        }`}
      />
      <Hint
        content={
          online ? primary : `${t("accountInfo.registered")}: ${registered}`
        }
        variant="text"
      >
        <span className="min-w-0 flex-1 truncate text-sm">{primary}</span>
      </Hint>
      {secondary && (
        <span className="shrink-0 text-xs text-faint">{secondary}</span>
      )}
    </div>
  );
}

function PeopleBlock({
  title,
  empty,
  emptyAction,
  entries,
  onlineIds,
  isLoading,
}: {
  title: string;
  empty: string;
  emptyAction?: React.ReactNode;
  entries: PeopleEntry[];
  onlineIds: ReadonlySet<string>;
  isLoading?: boolean;
}) {
  return (
    <section className="flex min-h-0 flex-1 flex-col gap-2">
      <header className="flex h-5 shrink-0 items-center gap-2">
        <Hint content={title} variant="text" truncatedOnly>
          <h3 className="min-w-0 flex-1 truncate text-sm font-semibold text-foreground">
            {title}
          </h3>
        </Hint>
        <span className="shrink-0 text-xs text-faint tabular-nums">
          {isLoading ? "…" : entries.length}
        </span>
      </header>

      {isLoading ? (
        <div
          aria-busy
          className="flex min-h-0 flex-1 flex-col gap-1 overflow-hidden"
        >
          {Array.from({ length: 3 }, (_, index) => (
            <div
              key={index}
              className="flex h-8 shrink-0 items-center gap-2 px-1.5"
            >
              <Skeleton className="size-5 shrink-0 rounded" />
              <Skeleton className="h-3 w-24 rounded" />
            </div>
          ))}
        </div>
      ) : entries.length === 0 ? (
        <div className="flex min-w-0 flex-col items-start gap-2">
          <p className="text-xs text-muted-foreground">{empty}</p>
          {emptyAction}
        </div>
      ) : (
        <div className="-mx-1.5 flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto">
          {entries.map((entry) => (
            <button
              key={entry.id}
              type="button"
              onClick={() => navigate({ name: "profile", userId: entry.id })}
              className="flex h-8 min-w-0 shrink-0 items-center gap-2 rounded-lg px-1.5 text-left transition-colors hover:bg-row-hover"
            >
              <PlayerHead user={entry} size={20} />
              <Hint content={entry.nickname} variant="text" truncatedOnly>
                <span className="min-w-0 flex-1 truncate text-sm text-foreground">
                  {entry.nickname}
                </span>
              </Hint>
              {onlineIds.has(entry.id) && (
                <span className="size-1.5 shrink-0 rounded-full bg-success" />
              )}
            </button>
          ))}
        </div>
      )}
    </section>
  );
}

function RelationAction({
  relation,
  isConnected,
  userId,
  onRequest,
}: {
  relation: "friend" | "outgoing" | "incoming" | "none";
  isConnected: boolean;
  userId: string;
  onRequest: (userId: string) => void;
}) {
  const { t } = useTranslation();

  if (relation === "friend") {
    return (
      <Button
        variant="outline"
        className="min-w-0"
        onClick={() =>
          navigate({ name: "people", section: "friends", peerId: userId })
        }
      >
        <MessageSquare />
        <Hint content={t("friends.chat")} variant="text" truncatedOnly>
          <span className="truncate">{t("friends.chat")}</span>
        </Hint>
      </Button>
    );
  }

  if (relation === "outgoing") {
    return (
      <Button variant="outline" className="min-w-0" onClick={openAddFriend}>
        <UserRoundCheck />
        <Hint content={t("friends.requestSent")} variant="text" truncatedOnly>
          <span className="truncate">{t("friends.requestSent")}</span>
        </Hint>
      </Button>
    );
  }

  if (relation === "incoming") {
    return (
      <Button
        variant="outline"
        className="min-w-0"
        onClick={() => navigate({ name: "people", section: "requests" })}
      >
        <UserPlus />
        <Hint content={t("friends.requests")} variant="text" truncatedOnly>
          <span className="truncate">{t("friends.requests")}</span>
        </Hint>
      </Button>
    );
  }

  return (
    <>
      <Button
        variant="outline"
        className="min-w-0"
        disabled={!isConnected}
        onClick={() => onRequest(userId)}
      >
        <UserPlus />
        <Hint content={t("friends.addFriend")} variant="text" truncatedOnly>
          <span className="truncate">{t("friends.addFriend")}</span>
        </Hint>
      </Button>
      {!isConnected && (
        <p className="text-center text-xs text-faint">
          {t("app.backendUnavailable")}
        </p>
      )}
    </>
  );
}
