import { useMemo, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { useAtomValue } from "jotai";
import {
  Crown,
  Globe,
  Heart,
  RefreshCw,
  Users,
  type IconComponent,
} from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Empty, EmptyDescription } from "@/components/ui/empty";
import { Hint } from "@renderer/components/Hint";
import { Panel } from "@renderer/components/layout/Panel";
import { HelpHint } from "@renderer/components/layout/HelpHint";
import { Skeleton } from "@/components/ui/skeleton";
import { formatNumber } from "@renderer/utilities/numbers";
import { PlayerHead } from "@renderer/features/accounts/AccountHead";
import { IUser } from "@/types/IUser";
import { friendsAtom, networkAtom } from "@renderer/stores/atoms";
import { navigate } from "@renderer/navigation/navigate";
import {
  ACHIEVEMENTS,
  levelFromPoints,
  resolveAchievementPoints,
} from "@renderer/utilities/achievements";
import {
  LeaderRow,
  buildFriendLeaderboard,
  buildGlobalLeaderboard,
  findSelfRow,
} from "./leaderboardRows";
import { useGlobalLeaderboard, useOwnLeaderboardRank } from "./useProfileData";

export function ProfileLeaderboard({
  user,
  points,
  achievementIds,
}: {
  user: IUser;
  points?: number;
  achievementIds?: readonly string[];
}) {
  const { t } = useTranslation();
  const friends = useAtomValue(friendsAtom);
  const isBackendOnline = useAtomValue(networkAtom);

  const global = useGlobalLeaderboard(true);
  const ownRank = useOwnLeaderboardRank(true);

  const self = useMemo(
    () => ({
      ...user,
      achievementPoints: points ?? user.achievementPoints,
      achievements: achievementIds
        ? [...achievementIds]
        : (user.achievements ?? []),
    }),
    [user, points, achievementIds],
  );

  const friendRows = useMemo(
    () =>
      buildFriendLeaderboard(
        self,
        friends.map((friend) => friend?.user),
        resolveAchievementPoints,
        levelFromPoints,
      ),
    [self, friends],
  );

  const ownTotals = useMemo(
    () => ({
      points: resolveAchievementPoints(
        self.achievementPoints,
        self.achievements,
      ),
      achievements: self.achievements.length,
      levelOf: levelFromPoints,
    }),
    [self],
  );

  const globalRows = useMemo(
    () =>
      global.data
        ? buildGlobalLeaderboard(global.data.users, user._id, ownTotals)
        : [],
    [global.data, user._id, ownTotals],
  );

  const friendSelf = findSelfRow(friendRows);
  const globalSelf = findSelfRow(globalRows);
  const isGlobalLoading = global.isPending && isBackendOnline;

  const globalFooter = globalSelf
    ? t("leaderboard.yourPlace", { rank: formatNumber(globalSelf.rank) })
    : ownRank.isPending || ownRank.isError
      ? null
      : !ownRank.data
        ? t("leaderboard.outsideTop")
        : ownRank.data.listed
          ? t("leaderboard.yourPlaceOutside", {
              rank: formatNumber(ownRank.data.rank),
              points: formatNumber(
                Math.max(ownRank.data.points, ownTotals.points),
              ),
            })
          : Math.max(ownRank.data.points, ownTotals.points) > 0
            ? t("leaderboard.hiddenFromBoard")
            : t("leaderboard.noPointsYet");

  return (
    <div className="grid h-full min-h-0 grid-cols-2 gap-3">
      <BoardPanel
        icon={Users}
        title={t("leaderboard.scope.friends")}
        hint={t("leaderboard.friendsHint")}
        rows={friendRows}
        formatNumber={formatNumber}
        onOpen={(id) => navigate({ name: "profile", userId: id })}
        empty={t("leaderboard.empty")}
        hintBelow={friendRows.length <= 1 ? t("leaderboard.empty") : null}
        footer={
          friendSelf && friendRows.length > 1
            ? t("leaderboard.friendsPlace", {
                rank: formatNumber(friendSelf.rank),
                total: formatNumber(friendRows.length),
              })
            : null
        }
      />

      <BoardPanel
        icon={Globe}
        title={t("leaderboard.scope.global")}
        hint={t("leaderboard.globalHint")}
        rows={globalRows}
        formatNumber={formatNumber}
        onOpen={(id) => navigate({ name: "profile", userId: id })}
        isLoading={isGlobalLoading}
        unavailable={
          !isBackendOnline || (!global.isPending && !global.data)
            ? t("leaderboard.unavailable")
            : null
        }
        empty={t("leaderboard.globalEmpty")}
        action={
          <Hint content={t("common.refresh")}>
            <Button
              variant="ghost"
              size="icon-sm"
              disabled={global.isFetching || !isBackendOnline}
              aria-label={t("common.refresh")}
              onClick={() => void global.refetch()}
            >
              <RefreshCw className={global.isFetching ? "animate-spin" : ""} />
            </Button>
          </Hint>
        }
        footer={globalFooter}
      />
    </div>
  );
}

function BoardPanel({
  icon,
  title,
  hint,
  rows,
  formatNumber,
  empty,
  hintBelow,
  footer,
  action,
  isLoading,
  unavailable,
  onOpen,
}: {
  icon: IconComponent;
  title: string;
  hint: string;
  rows: LeaderRow[];
  formatNumber: (value: number) => string;
  empty: string;
  hintBelow?: string | null;
  footer: string | null;
  action?: ReactNode;
  isLoading?: boolean;
  unavailable?: string | null;
  onOpen?: (id: string) => void;
}) {
  return (
    <Panel
      icon={icon}
      title={title}
      action={
        <>
          <HelpHint content={hint} />
          {action}
        </>
      }
      bodyClassName="flex min-h-0 flex-col gap-2 px-4 pb-4"
    >
      <div className="-mr-1 min-h-0 flex-1 overflow-y-auto pr-1">
        {isLoading ? (
          <BoardSkeleton />
        ) : unavailable ? (
          <PanelMessage text={unavailable} />
        ) : rows.length === 0 ? (
          <PanelMessage text={empty} />
        ) : (
          <div className="flex h-full min-h-0 flex-col gap-1">
            {rows.map((row) => (
              <BoardRow
                key={row.key}
                row={row}
                formatNumber={formatNumber}
                onOpen={row.isSelf || !row.id ? undefined : onOpen}
              />
            ))}
            {hintBelow && (
              <Empty className="min-h-16 px-5 py-2">
                <EmptyDescription className="text-xs">
                  {hintBelow}
                </EmptyDescription>
              </Empty>
            )}
          </div>
        )}
      </div>

      {footer && !isLoading && !unavailable && (
        <Hint content={footer} variant="text" truncatedOnly>
          <p className="shrink-0 truncate rounded-lg bg-surface-1 px-2.5 py-1.5 text-xs text-muted-foreground">
            {footer}
          </p>
        </Hint>
      )}
    </Panel>
  );
}

const SKELETON_NAME_WIDTHS = ["w-24", "w-16", "w-20", "w-28", "w-14"];

function BoardSkeleton() {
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
              className={`h-2.5 rounded ${SKELETON_NAME_WIDTHS[index % SKELETON_NAME_WIDTHS.length]}`}
            />
            <Skeleton className="h-2 w-20 rounded" />
          </div>
          <Skeleton className="h-3 w-8 shrink-0 rounded" />
        </div>
      ))}
    </div>
  );
}

function PanelMessage({ text }: { text: string }) {
  return (
    <Empty className="h-32 flex-none px-5 py-2">
      <EmptyDescription className="text-xs">{text}</EmptyDescription>
    </Empty>
  );
}

function BoardRow({
  row,
  formatNumber,
  onOpen,
}: {
  row: LeaderRow;
  formatNumber: (value: number) => string;
  onOpen?: (id: string) => void;
}) {
  const { t } = useTranslation();

  return (
    <div
      role={onOpen ? "button" : undefined}
      tabIndex={onOpen ? 0 : undefined}
      onClick={onOpen ? () => onOpen(row.id) : undefined}
      onKeyDown={
        onOpen
          ? (event) => {
              if (event.key !== "Enter" && event.key !== " ") return;
              event.preventDefault();
              onOpen(row.id);
            }
          : undefined
      }
      className={`flex h-11 min-w-0 items-center gap-2 rounded-lg px-2 ${
        row.isSelf ? "bg-row-selected" : "bg-surface-1"
      } ${onOpen ? "cursor-pointer transition-colors hover:bg-surface-3" : ""}`}
    >
      <RankBadge rank={row.rank} />

      <PlayerHead
        user={{
          id: row.id,
          nickname: row.nickname,
          platform: row.platform,
          uuid: row.uuid,
          headUrl: row.headUrl,
        }}
        size={28}
      />

      <div className="min-w-0 flex-1">
        <p className="flex min-w-0 items-center gap-1 text-sm font-medium">
          <Hint content={row.nickname} variant="text" truncatedOnly>
            <span className="truncate">{row.nickname}</span>
          </Hint>
          {row.isDonor && (
            <Heart className="size-2.5 shrink-0 fill-primary text-primary" />
          )}
          {row.isSelf && (
            <span className="shrink-0 text-xs font-normal text-muted-foreground">
              {t("leaderboard.you")}
            </span>
          )}
        </p>
        <Hint
          content={`${t("achievements.level")} ${formatNumber(row.level)} · ${formatNumber(row.achievements)}/${ACHIEVEMENTS.length}`}
          variant="text"
          truncatedOnly
        >
          <p className="truncate text-xs text-faint tabular-nums">
            {t("achievements.level")} {formatNumber(row.level)} ·{" "}
            {formatNumber(row.achievements)}/{ACHIEVEMENTS.length}
          </p>
        </Hint>
      </div>

      <span className="shrink-0 text-sm whitespace-nowrap tabular-nums text-foreground">
        {formatNumber(row.points)}
      </span>
    </div>
  );
}

function RankBadge({ rank }: { rank: number }) {
  return (
    <span
      className={`flex size-6 shrink-0 items-center justify-center rounded-full bg-surface-3 text-2xs whitespace-nowrap tabular-nums ${
        rank <= 3 ? "text-chart-4" : "text-muted-foreground"
      }`}
    >
      {rank === 1 ? <Crown className="size-3" /> : rank}
    </span>
  );
}
