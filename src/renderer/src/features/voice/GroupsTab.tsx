import { useEffect, useMemo, useState } from "react";
import { useAtom, useAtomValue, useSetAtom } from "jotai";
import { useTranslation } from "react-i18next";
import type { TFunction } from "i18next";
import { toast } from "@renderer/utilities/toast";
import {
  BellOff,
  KeyRound,
  Loader2,
  MessageSquare,
  Plus,
  SearchX,
  Settings2,
  TriangleAlert,
  Users,
} from "@/components/icons";
import { Hint } from "@renderer/components/Hint";
import { Button } from "@/components/ui/button";
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuTrigger,
} from "@/components/ui/context-menu";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { RemovalItem, RemovalList } from "@renderer/components/RemovalCollapse";
import { cn } from "@/lib/utils";
import type { IGroup } from "@/types/Voice";
import {
  accountAtom,
  authDataAtom,
  friendSocketAtom,
  friendsAtom,
  groupUnreadsAtom,
  groupsAtom,
  groupsLoadFailedAtom,
  mutedGroupsAtom,
  openGroupChatIdAtom,
  ownPresenceAtom,
  saveMutedGroups,
  shareOwnerAccountKeyAtom,
  shareStateAtom,
  voiceSessionMetaAtom,
} from "@renderer/stores/atoms";
import {
  buildGroupList,
  filterGroupList,
  groupInitials,
  type GroupListEntry,
} from "@renderer/features/voice/groupList";
import { describePreview } from "@renderer/features/friends/chatSummary";
import {
  groupMentionsAtom,
  groupPreviewsAtom,
} from "@renderer/features/friends/groupUnreads";
import { useRedact } from "@renderer/features/streamer/streamerMode";
import {
  groupsSettledForAtom,
  loadGroups,
} from "@renderer/features/friends/groups";
import { accountIdentity } from "@renderer/features/accounts/identity";
import { groupPanelIdAtom } from "@renderer/features/voice/state";
import { useGroupGameInvite } from "@renderer/features/voice/useGroupGameInvite";
import { voiceDisconnect } from "@renderer/utilities/voiceClient";
import {
  isGroupLimitFailure,
  joinGroupByCode,
} from "@renderer/utilities/groupJoin";
import { parseGroupJoinCode } from "@renderer/utilities/packShare";
import { canCurrentAccountManageShare } from "@renderer/utilities/shareAccount";
import {
  consumeRecentFailure,
  showFailureToast,
} from "@renderer/utilities/failures";
import { GroupPanel } from "./GroupPanel";
import { GroupsListSkeleton } from "./GroupsSkeleton";
import {
  GroupMenuItems,
  type GroupMenuActions,
  type GroupMenuIntent,
} from "./GroupMenuItems";
import { joinGroupVoice, VoiceJoinButton } from "./VoiceRooms";
import { ignoreFailure } from "@renderer/utilities/ignoreFailure";
import { countFeature } from "@renderer/features/usage/usage";
import { SearchField } from "@renderer/components/SearchField";

const api = window.api;
const SEARCH_THRESHOLD = 5;

function describeGroupPreview(
  preview: GroupListEntry["preview"],
  ownUserId: string | undefined,
  t: TFunction,
): string {
  const described = describePreview(preview, ownUserId);
  if (!described) return "";

  const body = described.labelKey ? t(described.labelKey) : described.text;
  const author = described.isOwn ? t("friends.you") : preview?.senderName;
  return author ? `${author}: ${body}` : body;
}

function GroupRow({
  entry,
  ownUserId,
  isBusy,
  canInviteToGame,
  actions,
  t,
}: {
  entry: GroupListEntry;
  ownUserId?: string;
  isBusy: boolean;
  canInviteToGame: boolean;
  actions: GroupMenuActions & {
    onOpenChat: () => void;
    onOpenSettings: () => void;
  };
  t: TFunction;
}) {
  const { group, voiceCount, isActiveRoom, isMuted, unread, mentions } = entry;
  const isStreaming = useRedact().active;
  const described = describeGroupPreview(entry.preview, ownUserId, t);
  const preview =
    described && isStreaming ? t("streamer.messageHidden") : described;

  return (
    <ContextMenu>
      <ContextMenuTrigger asChild>
        <div
          className={cn(
            "group/row flex min-w-0 flex-col rounded-xl transition-colors",
            isActiveRoom
              ? "bg-success/10"
              : "hover:bg-row-hover data-[state=open]:bg-row-hover",
          )}
        >
          <div className="flex h-13 min-w-0 items-center gap-2 pr-1.5 pl-2">
            <button
              type="button"
              onClick={actions.onOpenChat}
              className="flex h-full min-w-0 flex-1 items-center gap-2.5 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <span className="relative shrink-0">
                <span className="flex size-9 items-center justify-center rounded-lg bg-surface-3 text-xs font-semibold text-muted-foreground">
                  {groupInitials(group.name)}
                </span>
                {unread > 0 && (
                  <span
                    className={cn(
                      "absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-2xs leading-none tabular-nums",
                      isMuted
                        ? "bg-surface-3 text-muted-foreground"
                        : "bg-info/15 text-info",
                    )}
                    aria-label={t("friends.newMessage")}
                  >
                    {unread > 99 ? "99+" : unread}
                  </span>
                )}
              </span>

              <span className="min-w-0 flex-1">
                <span className="flex min-w-0 items-center gap-1.5">
                  <Hint content={group.name} variant="text" truncatedOnly>
                    <span className="min-w-0 truncate text-sm font-medium">
                      {group.name}
                    </span>
                  </Hint>
                  {mentions > 0 && (
                    <Hint content={t("friends.mentioned")}>
                      <span
                        className="flex size-4 shrink-0 items-center justify-center rounded-full bg-info/15 text-2xs leading-none font-semibold text-info"
                        aria-label={t("friends.mentioned")}
                      >
                        @
                      </span>
                    </Hint>
                  )}
                  {isMuted && (
                    <Hint content={t("groups.muteNotifications")}>
                      <BellOff className="size-3 shrink-0 text-faint" />
                    </Hint>
                  )}
                </span>
                {preview && voiceCount === 0 ? (
                  <Hint content={preview} variant="text" truncatedOnly>
                    <span
                      className={cn(
                        "block truncate text-xs",
                        unread > 0 && !isMuted
                          ? "text-foreground"
                          : "text-muted-foreground",
                      )}
                    >
                      {preview}
                    </span>
                  </Hint>
                ) : (
                  <span className="flex min-w-0 items-center gap-1 text-xs text-muted-foreground">
                    <Users className="size-3 shrink-0 text-faint" />
                    <span className="tabular-nums">{group.members.length}</span>
                    {voiceCount > 0 && (
                      <>
                        <span className="text-faint">·</span>
                        <Hint
                          content={t("voice.inVoiceCount", {
                            count: voiceCount,
                          })}
                          variant="text"
                          truncatedOnly
                        >
                          <span className="truncate text-success">
                            {t("voice.inVoiceCount", { count: voiceCount })}
                          </span>
                        </Hint>
                      </>
                    )}
                  </span>
                )}
              </span>
            </button>

            <span className="flex shrink-0 items-center gap-0.5">
              <VoiceJoinButton
                compact
                isActiveRoom={isActiveRoom}
                isBusy={isBusy}
                onJoin={actions.onJoinVoice}
                t={t}
              />

              <Hint content={t("groups.manage")}>
                <Button
                  size="icon-sm"
                  variant="ghost"
                  className="size-7 text-faint transition-colors hover:text-foreground"
                  onClick={actions.onOpenSettings}
                  aria-label={t("groups.manage")}
                >
                  <Settings2 className="size-3.5" />
                </Button>
              </Hint>
            </span>
          </div>
        </div>
      </ContextMenuTrigger>
      <ContextMenuContent className="min-w-56">
        <GroupMenuItems
          menu="context"
          group={group}
          isActiveRoom={isActiveRoom}
          isBusy={isBusy}
          isMuted={isMuted}
          canInviteToGame={canInviteToGame}
          actions={actions}
          t={t}
        />
      </ContextMenuContent>
    </ContextMenu>
  );
}

export function GroupsTab({
  createOpen,
  joinOpen,
  onCreateOpenChange,
  onJoinOpenChange,
}: {
  createOpen?: boolean;
  joinOpen?: boolean;
  onCreateOpenChange?: (open: boolean) => void;
  onJoinOpenChange?: (open: boolean) => void;
} = {}) {
  const account = useAtomValue(accountAtom);
  const authData = useAtomValue(authDataAtom);
  const groups = useAtomValue(groupsAtom);
  const hasLoadFailed = useAtomValue(groupsLoadFailedAtom);
  const friends = useAtomValue(friendsAtom);
  const friendSocket = useAtomValue(friendSocketAtom);
  const groupUnreads = useAtomValue(groupUnreadsAtom);
  const groupMentions = useAtomValue(groupMentionsAtom);
  const groupPreviews = useAtomValue(groupPreviewsAtom);
  const session = useAtomValue(voiceSessionMetaAtom);
  const ownPresence = useAtomValue(ownPresenceAtom);
  const shareState = useAtomValue(shareStateAtom);
  const shareOwnerAccountKey = useAtomValue(shareOwnerAccountKeyAtom);
  const groupsSettledFor = useAtomValue(groupsSettledForAtom);
  const [mutedGroups, setMutedGroups] = useAtom(mutedGroupsAtom);
  const [panelGroupId, setPanelGroupId] = useAtom(groupPanelIdAtom);
  const setChatGroupId = useSetAtom(openGroupChatIdAtom);
  const { t } = useTranslation();

  const [localCreateOpen, setLocalCreateOpen] = useState(false);
  const [localJoinOpen, setLocalJoinOpen] = useState(false);
  const [createName, setCreateName] = useState("");
  const [joinCode, setJoinCode] = useState("");
  const [query, setQuery] = useState("");
  const [busyGroupId, setBusyGroupId] = useState("");
  const [panelIntent, setPanelIntent] = useState<{
    groupId: string;
    intent: GroupMenuIntent;
  } | null>(null);
  const [isReloading, setReloading] = useState(false);
  const inviteGroupToGame = useGroupGameInvite(friendSocket);
  const [isSubmitting, setSubmitting] = useState(false);

  const isCreateOpen = createOpen ?? localCreateOpen;
  const isJoinOpen = joinOpen ?? localJoinOpen;
  const setCreateOpen = onCreateOpenChange ?? setLocalCreateOpen;
  const setJoinOpen = onJoinOpenChange ?? setLocalJoinOpen;

  const accessToken = account?.accessToken || "";
  const accountKey = account ? accountIdentity(account) : null;
  const isInitialLoading =
    Boolean(accessToken && accountKey) &&
    groups.length === 0 &&
    groupsSettledFor !== accountKey;

  useEffect(() => {
    if (!accessToken || !accountKey || groupsSettledFor === accountKey) return;
    void loadGroups().catch(ignoreFailure);
  }, [accessToken, accountKey, groupsSettledFor]);

  const canManageCurrentShare = canCurrentAccountManageShare(
    shareOwnerAccountKey,
    account,
  );
  const shareWorldTarget =
    canManageCurrentShare &&
    shareState.phase === "online" &&
    shareState.slug &&
    shareState.sessionId &&
    shareState.publicAddress
      ? {
          type: "world" as const,
          slug: shareState.slug,
          sessionId: shareState.sessionId,
          publicAddress: shareState.publicAddress,
          visibility: shareState.visibility,
        }
      : null;
  const gameInviteTarget = ownPresence.serverAddress
    ? { type: "server" as const }
    : shareWorldTarget;

  const entries = useMemo(
    () =>
      buildGroupList(groups, {
        activeRoomId:
          session.state === "disconnected" ? undefined : session.roomId,
        unreads: groupUnreads,
        mentions: groupMentions,
        previews: groupPreviews,
        mutedIds: mutedGroups,
      }),
    [
      groupMentions,
      groupPreviews,
      groupUnreads,
      groups,
      mutedGroups,
      session.roomId,
      session.state,
    ],
  );

  const visible = useMemo(
    () => filterGroupList(entries, query),
    [entries, query],
  );

  const groupKeys = useMemo(
    () => new Set(entries.map((entry) => entry.group._id)),
    [entries],
  );

  const panelEntry = panelGroupId
    ? entries.find((entry) => entry.group._id === panelGroupId)
    : undefined;

  const reloadGroups = async () => {
    if (isReloading) return;
    setReloading(true);
    try {
      const ok = await loadGroups();
      if (!ok) {
        showFailureToast(t("groups.loadFailed"), undefined, {
          channels: ["backend:groupsList"],
          fallbackDescription: t("groups.checkConnection"),
        });
      }
    } finally {
      setReloading(false);
    }
  };

  const openGroup = (groupId: string) => {
    setPanelIntent(null);
    setPanelGroupId(groupId);
    setChatGroupId(groupId);
  };

  const openGroupIntent = (groupId: string, intent: GroupMenuIntent) => {
    setPanelIntent({ groupId, intent });
    setPanelGroupId(groupId);
  };

  const handleJoinVoice = async (group: IGroup) => {
    setBusyGroupId(group._id);
    try {
      await joinGroupVoice(group, t);
    } finally {
      setBusyGroupId("");
    }
  };

  const handleCreate = async () => {
    const name = createName.trim();
    if (!name || isSubmitting) return;

    setSubmitting(true);
    const group = await api.backend.groupCreate(accessToken, name);
    setSubmitting(false);

    if (!group) {
      const channels = ["backend:groupCreate"];
      const conflict = consumeRecentFailure({ channels, status: 409 });
      if (isGroupLimitFailure(conflict?.message)) {
        toast.warning(t("groups.limitReached"), {
          description: t("groups.limitReachedHint"),
        });
        return;
      }
      showFailureToast(t("groups.createFailed"), undefined, { channels });
      return;
    }

    setCreateName("");
    setCreateOpen(false);
    void loadGroups();
    openGroup(group._id);
    countFeature("groups.create");
    toast.success(t("groups.created"), { subject: group.name });
  };

  const handleJoinByCode = async () => {
    const code = parseGroupJoinCode(joinCode) ?? joinCode.trim();
    if (!code || isSubmitting) return;
    countFeature("groups.join");

    setSubmitting(true);
    const joined = await joinGroupByCode(code, t);
    setSubmitting(false);
    if (!joined) return;

    setJoinCode("");
    setJoinOpen(false);
    if (joined.wasMember) openGroup(joined.group._id);
  };

  const toggleMute = (group: IGroup) => {
    setMutedGroups((prev) => {
      const next = prev.includes(group._id)
        ? prev.filter((id) => id !== group._id)
        : [...prev, group._id];
      saveMutedGroups(next);
      return next;
    });
  };

  const inviteToGame = (group: IGroup) => {
    if (!friendSocket || !gameInviteTarget) return;
    countFeature("groups.inviteGame");

    const friendIds = new Set(friends.map((friend) => friend.user._id));
    const recipients = group.members.filter(
      (member) => member._id !== authData?.sub && friendIds.has(member._id),
    );

    if (recipients.length === 0) {
      toast.info(t("groups.noGameInviteRecipients"));
      return;
    }

    inviteGroupToGame(
      recipients.map((member) => member._id),
      gameInviteTarget,
    );
  };

  const dialogs = (
    <>
      <Dialog
        open={isCreateOpen}
        onOpenChange={(open) => {
          setCreateOpen(open);
          if (!open) setCreateName("");
        }}
      >
        <DialogContent className="sm:w-min sm:max-w-md sm:min-w-sm">
          <DialogHeader>
            <DialogTitle>{t("groups.create")}</DialogTitle>
            <DialogDescription>{t("groups.createHint")}</DialogDescription>
          </DialogHeader>

          <div className="grid gap-2">
            <Input
              value={createName}
              onChange={(event) => setCreateName(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") void handleCreate();
              }}
              placeholder={t("groups.createPlaceholder")}
              maxLength={48}
              autoFocus
            />
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setCreateOpen(false)}>
              {t("common.cancel")}
            </Button>
            <Button
              disabled={!createName.trim() || isSubmitting}
              onClick={() => void handleCreate()}
            >
              {isSubmitting && <Loader2 className="size-4 animate-spin" />}
              {t("groups.create")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={isJoinOpen}
        onOpenChange={(open) => {
          setJoinOpen(open);
          if (!open) setJoinCode("");
        }}
      >
        <DialogContent className="sm:w-min sm:max-w-md sm:min-w-sm">
          <DialogHeader>
            <DialogTitle>{t("groups.joinByCode")}</DialogTitle>
            <DialogDescription>{t("groups.joinByCodeHint")}</DialogDescription>
          </DialogHeader>

          <div className="grid gap-2">
            <Input
              value={joinCode}
              onChange={(event) =>
                setJoinCode(
                  parseGroupJoinCode(event.target.value) ?? event.target.value,
                )
              }
              onKeyDown={(event) => {
                if (event.key === "Enter") void handleJoinByCode();
              }}
              placeholder={t("groups.codePlaceholder")}
              className="font-mono"
              maxLength={64}
              autoFocus
            />
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setJoinOpen(false)}>
              {t("common.cancel")}
            </Button>
            <Button
              disabled={!joinCode.trim() || isSubmitting}
              onClick={() => void handleJoinByCode()}
            >
              {isSubmitting && <Loader2 className="size-4 animate-spin" />}
              {t("groups.joinByCode")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );

  if (panelEntry) {
    return (
      <>
        <GroupPanel
          key={panelEntry.group._id}
          group={panelEntry.group}
          isActiveRoom={panelEntry.isActiveRoom}
          isBusy={busyGroupId === panelEntry.group._id}
          voiceIdentities={panelEntry.voiceIdentities}
          isMuted={panelEntry.isMuted}
          canInviteToGame={Boolean(gameInviteTarget && friendSocket)}
          initialIntent={
            panelIntent?.groupId === panelEntry.group._id
              ? panelIntent.intent
              : undefined
          }
          onBack={() => {
            setPanelIntent(null);
            setPanelGroupId(null);
          }}
          onJoinVoice={() => void handleJoinVoice(panelEntry.group)}
          onLeaveVoice={() => void voiceDisconnect()}
          onToggleMute={() => toggleMute(panelEntry.group)}
          onInviteToGame={() => inviteToGame(panelEntry.group)}
        />
        {dialogs}
      </>
    );
  }

  if (isInitialLoading && !hasLoadFailed) {
    return (
      <>
        <GroupsListSkeleton />
        {dialogs}
      </>
    );
  }

  return (
    <div className="flex h-full min-h-0 flex-col gap-2">
      {entries.length >= SEARCH_THRESHOLD && (
        <SearchField
          className="shrink-0"
          inputClassName="text-xs"
          value={query}
          placeholder={t("groups.searchPlaceholder")}
          aria-label={t("groups.searchPlaceholder")}
          onValueChange={setQuery}
        />
      )}

      {entries.length === 0 ? (
        <Empty className="min-h-0 px-4">
          <EmptyHeader>
            <EmptyMedia
              variant="icon"
              className={cn(accessToken && hasLoadFailed && "text-warning")}
            >
              {accessToken && hasLoadFailed ? (
                <TriangleAlert />
              ) : (
                <MessageSquare />
              )}
            </EmptyMedia>
            <EmptyTitle>
              {!accessToken
                ? t("friends.sessionLost")
                : hasLoadFailed
                  ? t("groups.loadFailed")
                  : t("groups.noGroupsTitle")}
            </EmptyTitle>
            <EmptyDescription className="text-xs leading-5">
              {!accessToken
                ? t("friends.sessionLostHint")
                : hasLoadFailed
                  ? t("groups.loadFailedHint")
                  : t("groups.noGroupsHint")}
            </EmptyDescription>
          </EmptyHeader>
          {accessToken && (
            <EmptyContent>
              {hasLoadFailed ? (
                <Button
                  variant="outline"
                  size="sm"
                  disabled={isReloading}
                  onClick={() => void reloadGroups()}
                >
                  {isReloading && <Loader2 className="size-3.5 animate-spin" />}
                  {t("common.retry")}
                </Button>
              ) : (
                <div className="flex items-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setCreateOpen(true)}
                  >
                    <Plus className="size-3.5" />
                    {t("groups.createShort")}
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setJoinOpen(true)}
                  >
                    <KeyRound className="size-3.5" />
                    {t("groups.joinByCodeShort")}
                  </Button>
                </div>
              )}
            </EmptyContent>
          )}
        </Empty>
      ) : (
        <>
          {hasLoadFailed && (
            <div className="flex shrink-0 items-center gap-2 rounded-lg bg-warning/10 px-2.5 py-1.5">
              <TriangleAlert className="size-3.5 shrink-0 text-warning" />
              <Hint
                content={t("groups.loadFailed")}
                variant="text"
                truncatedOnly
              >
                <span className="min-w-0 flex-1 truncate text-xs text-muted-foreground">
                  {t("groups.loadFailed")}
                </span>
              </Hint>
              <Button
                size="xs"
                variant="ghost"
                className="shrink-0"
                disabled={isReloading}
                onClick={() => void reloadGroups()}
              >
                {isReloading && <Loader2 className="size-3 animate-spin" />}
                {t("common.retry")}
              </Button>
            </div>
          )}
          {visible.length === 0 ? (
            <Empty className="min-h-0 gap-3 px-4">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <SearchX />
                </EmptyMedia>
                <EmptyTitle>{t("groups.nothingFound")}</EmptyTitle>
                <EmptyDescription className="text-xs leading-5">
                  {t("groups.nothingFoundHint")}
                </EmptyDescription>
              </EmptyHeader>
              <Button size="sm" variant="outline" onClick={() => setQuery("")}>
                {t("common.clearSearch")}
              </Button>
            </Empty>
          ) : (
            <ScrollArea className="-mx-1 min-h-0 flex-1 px-1">
              <div className="flex flex-col gap-0.5 pb-1">
                <RemovalList sourceKeys={groupKeys}>
                  {visible.map((entry) => (
                    <RemovalItem
                      key={entry.group._id}
                      itemKey={entry.group._id}
                    >
                      <GroupRow
                        entry={entry}
                        ownUserId={authData?.sub}
                        isBusy={busyGroupId === entry.group._id}
                        canInviteToGame={Boolean(
                          gameInviteTarget && friendSocket,
                        )}
                        actions={{
                          onOpenChat: () => setChatGroupId(entry.group._id),
                          onOpenSettings: () => openGroup(entry.group._id),
                          onJoinVoice: () => void handleJoinVoice(entry.group),
                          onLeaveVoice: () => void voiceDisconnect(),
                          onToggleMute: () => toggleMute(entry.group),
                          onInviteToGame: () => inviteToGame(entry.group),
                          onIntent: (intent) =>
                            openGroupIntent(entry.group._id, intent),
                        }}
                        t={t}
                      />
                    </RemovalItem>
                  ))}
                </RemovalList>
              </div>
            </ScrollArea>
          )}
        </>
      )}

      {(isInitialLoading || entries.length > 0) && (
        <div className="flex shrink-0 items-center gap-1.5 border-t border-border pt-2">
          <Button
            size="sm"
            variant="outline"
            className="h-8 min-w-0 flex-1"
            disabled={!accessToken}
            onClick={() => setCreateOpen(true)}
          >
            <Plus className="size-3.5" />
            <Hint
              content={t("groups.createShort")}
              variant="text"
              truncatedOnly
            >
              <span className="truncate">{t("groups.createShort")}</span>
            </Hint>
          </Button>
          <Button
            size="sm"
            variant="outline"
            className="h-8 min-w-0 flex-1"
            disabled={!accessToken}
            onClick={() => setJoinOpen(true)}
          >
            <KeyRound className="size-3.5" />
            <Hint
              content={t("groups.joinByCodeShort")}
              variant="text"
              truncatedOnly
            >
              <span className="truncate">{t("groups.joinByCodeShort")}</span>
            </Hint>
          </Button>
        </div>
      )}

      {dialogs}
    </div>
  );
}
