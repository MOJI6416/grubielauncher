import { type ReactNode, useEffect, useMemo, useState } from "react";
import { useAtomValue } from "jotai";
import { useTranslation } from "react-i18next";
import { toast } from "@renderer/utilities/toast";
import {
  AlertTriangle,
  Headphones,
  HeadphoneOff,
  Link2,
  Mic,
  MicOff,
  PhoneOff,
  RotateCw,
  Settings,
  Settings2,
  UserPlus,
} from "@/components/icons";
import { AccountHead } from "@renderer/features/accounts/AccountHead";
import { useFaceLookup } from "@renderer/features/accounts/faceDirectory";
import { Hint } from "@renderer/components/Hint";
import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { ScrollArea } from "@/components/ui/scroll-area";
import { cn } from "@/lib/utils";
import {
  accountAtom,
  authDataAtom,
  friendSocketAtom,
  groupsAtom,
  voiceSessionAtom,
} from "@renderer/stores/atoms";
import { voiceLocalLevelAtom } from "@renderer/features/voice/state";
import {
  isVoiceLive,
  micButtonState,
  qualityRank,
  voiceRoomKind,
  voiceStatusKey,
} from "@renderer/features/voice/roomModel";
import {
  isAloneInRoom,
  pingableMembers,
  ROSTER_NAME_ROWS,
  rosterLayout,
  sortVoiceParticipants,
  splitOverflow,
} from "@renderer/features/voice/participants";
import {
  micIssueHintKey,
  micIssueTitleKey,
} from "@renderer/features/voice/errors";
import { canKickFromVoice } from "@renderer/features/voice/permissions";
import { groupConfirmCopy } from "@renderer/features/voice/groupConfirmations";
import { useVoicePing } from "@renderer/features/voice/useVoicePing";
import { Confirmation } from "@renderer/components/Modals/Confirmation";
import {
  voiceDisconnect,
  voiceRetryMic,
  voiceSetDeafened,
  voiceSetMicMuted,
} from "@renderer/utilities/voiceClient";
import { showFailureToast } from "@renderer/utilities/failures";
import { VoiceAudioPanel } from "./VoiceAudioPanel";
import { VoiceParticipantChip } from "./VoiceParticipantChip";
import { copyWithFeedback } from "@renderer/utilities/copyFeedback";
import { buildGroupInviteUrl } from "@renderer/utilities/packShare";
import { formatClock } from "@renderer/utilities/duration";
import { useElementWidth } from "@renderer/utilities/useElementWidth";

const api = window.api;
const PING_COOLDOWN_MS = 60_000;
const LEVEL_BARS = 4;
const WIDE_BAR_WIDTH = 960;

function QualityBars({ rank }: { rank: number }) {
  return (
    <span className="flex items-end gap-[2px]" aria-hidden>
      {[0, 1, 2].map((index) => (
        <span
          key={index}
          className={cn(
            "w-[3px] rounded-[1px]",
            index === 0 ? "h-1.5" : index === 1 ? "h-2.5" : "h-3.5",
            index < rank
              ? rank >= 3
                ? "bg-success"
                : rank === 2
                  ? "bg-success/70"
                  : "bg-warning"
              : "bg-surface-3",
          )}
        />
      ))}
    </span>
  );
}

function LevelMeter({ level }: { level: number }) {
  return (
    <span className="flex w-1 flex-col-reverse gap-[2px]" aria-hidden>
      {Array.from({ length: LEVEL_BARS }, (_, index) => (
        <span
          key={index}
          className={cn(
            "h-1 w-full rounded-[1px] transition-colors duration-75",
            index < level
              ? index === LEVEL_BARS - 1
                ? "bg-warning"
                : "bg-success"
              : "bg-surface-3",
          )}
        />
      ))}
    </span>
  );
}

function BarAction({
  label,
  icon,
  isWide,
  onClick,
}: {
  label: string;
  icon: ReactNode;
  isWide: boolean;
  onClick: () => void;
}) {
  return (
    <Hint content={isWide ? undefined : label}>
      <Button
        size={isWide ? "xs" : "icon-xs"}
        variant="outline"
        className="shrink-0"
        onClick={onClick}
        aria-label={label}
      >
        {isWide ? label : icon}
      </Button>
    </Hint>
  );
}

export function VoiceCallBar({ className }: { className?: string }) {
  const session = useAtomValue(voiceSessionAtom);
  const account = useAtomValue(accountAtom);
  const authData = useAtomValue(authDataAtom);
  const groups = useAtomValue(groupsAtom);
  const socket = useAtomValue(friendSocketAtom);
  const localLevel = useAtomValue(voiceLocalLevelAtom);
  const { t } = useTranslation();

  const [now, setNow] = useState(() => Date.now());
  const { ping, pending, pingedAt } = useVoicePing(socket);
  const [kickTarget, setKickTarget] = useState<{
    identity: string;
    name: string;
  } | null>(null);

  const bar = useElementWidth();
  const middle = useElementWidth();
  const isWide = bar.width >= WIDE_BAR_WIDTH;

  const isLive = isVoiceLive(session.state);

  useEffect(() => {
    if (!isLive || !session.connectedAt) return;
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [isLive, session.connectedAt]);

  const currentGroup = useMemo(
    () => groups.find((group) => group._id === session.roomId),
    [groups, session.roomId],
  );

  const faceOf = useFaceLookup();

  const participantFace = (participant: { identity: string; name: string }) =>
    faceOf({
      _id: participant.identity,
      nickname: participant.name,
    });

  const participants = useMemo(
    () => sortVoiceParticipants(session.participants),
    [session.participants],
  );

  const selfId = authData?.sub || "";
  const roomKind = voiceRoomKind(session.roomId);
  const roomTitle =
    roomKind === "direct"
      ? session.roomName
      : (currentGroup?.name ?? session.roomName);

  const pingTargets = useMemo(() => {
    if (roomKind !== "group" || !currentGroup) return [];
    return pingableMembers(
      currentGroup.members,
      participants.map((participant) => participant.identity),
      selfId,
    );
  }, [currentGroup, participants, roomKind, selfId]);

  if (session.state === "disconnected") return null;

  const micState = micButtonState(session);
  const alone = isAloneInRoom(participants);
  const layout = rosterLayout(participants.length, middle.width);
  const roster = splitOverflow(participants, layout.limit);
  const micIssueTitle = micIssueTitleKey(session.micIssue);
  const micActionLabel =
    micState === "broken"
      ? t("voice.micRetry")
      : session.isMicMuted
        ? t("voice.unmute")
        : t("voice.mute");
  const hasMicSettings = api.platform === "win32" || api.platform === "darwin";

  const handleCopyInvite = async () => {
    if (!currentGroup) return;
    await copyWithFeedback(buildGroupInviteUrl(currentGroup.code));
  };

  const handleKick = async (identity: string) => {
    const accessToken = account?.accessToken || "";
    if (!accessToken || !session.roomId) return;

    const ok = await api.backend.groupKickMember(
      accessToken,
      session.roomId,
      identity,
    );
    if (!ok) {
      showFailureToast(t("groups.actionError"), undefined, {
        channels: ["backend:groupKickMember"],
      });
      return;
    }
    toast.success(t("groups.kicked"));
  };

  const kickCopy = groupConfirmCopy("kick");

  const handlePing = (memberId: string) => {
    if (!currentGroup) return;
    ping(memberId, currentGroup._id);
  };

  const pingButton = pingTargets.length > 0 && (
    <Popover>
      <Hint content={t("groups.inviteToVoice")}>
        <PopoverTrigger asChild>
          <Button
            size="icon"
            variant="outline"
            className="size-8 shrink-0"
            aria-label={t("groups.inviteToVoice")}
          >
            <UserPlus className="size-4" />
          </Button>
        </PopoverTrigger>
      </Hint>
      <PopoverContent align="end" side="bottom" className="w-64 p-2">
        <p className="mb-1.5 px-1 text-xs text-muted-foreground">
          {t("groups.inviteToVoiceHint")}
        </p>
        <ScrollArea className="max-h-56">
          <div className="flex flex-col gap-0.5 pr-2">
            {pingTargets.map((member) => {
              const cooling =
                now - (pingedAt[member._id] ?? 0) < PING_COOLDOWN_MS;
              const isSending = pending.includes(member._id);

              return (
                <div
                  key={member._id}
                  className="flex h-9 min-w-0 items-center gap-2 rounded-md px-1.5 hover:bg-row-hover"
                >
                  <AccountHead
                    account={faceOf({
                      _id: member._id,
                      nickname: member.nickname,
                    })}
                    size={24}
                  />
                  <Hint content={member.nickname} variant="text" truncatedOnly>
                    <span className="min-w-0 flex-1 truncate text-xs">
                      {member.nickname}
                    </span>
                  </Hint>
                  <Button
                    size="xs"
                    variant={cooling || isSending ? "ghost" : "secondary"}
                    disabled={cooling || isSending}
                    onClick={() => handlePing(member._id)}
                  >
                    {isSending
                      ? t("groups.voicePinging")
                      : cooling
                        ? t("groups.voicePingSentShort")
                        : t("groups.voicePing")}
                  </Button>
                </div>
              );
            })}
          </div>
        </ScrollArea>
      </PopoverContent>
    </Popover>
  );

  return (
    <section
      ref={bar.ref}
      className={cn(
        "flex h-[72px] shrink-0 items-stretch gap-3 overflow-hidden border-b border-border px-3 py-2",
        className,
      )}
    >
      <div
        className={cn(
          "flex shrink-0 flex-col justify-center gap-1",
          isWide ? "w-[188px]" : "w-36",
        )}
      >
        <div className="flex min-w-0 items-center gap-2">
          <Headphones
            className={cn(
              "size-4 shrink-0",
              isLive ? "text-success" : "animate-pulse text-warning",
            )}
          />
          <Hint content={roomTitle} variant="text" truncatedOnly>
            <span className="min-w-0 truncate text-sm font-medium">
              {roomTitle || t("voice.title")}
            </span>
          </Hint>
        </div>

        <div className="flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
          <Hint
            content={t(voiceStatusKey(session.state))}
            variant="text"
            truncatedOnly
          >
            <span className="truncate">{t(voiceStatusKey(session.state))}</span>
          </Hint>
          {session.state === "connected" && session.connectedAt > 0 && (
            <>
              <span className="text-faint">·</span>
              <span className="shrink-0 text-faint tabular-nums">
                {formatClock(now - session.connectedAt)}
              </span>
            </>
          )}
          <span className="ml-auto shrink-0">
            <QualityBars rank={qualityRank(session.quality)} />
          </span>
        </div>

        {session.pttEnabled && (
          <div className="flex min-w-0 items-center gap-1.5">
            <span
              className={cn(
                "flex h-5 shrink-0 items-center rounded px-1.5 text-xs font-medium",
                session.pttPressed
                  ? "bg-success/20 text-success"
                  : "bg-surface-3 text-faint",
              )}
            >
              PTT
            </span>
            <Hint
              content={session.pttBindLabel || t("settings.voicePttKeyNone")}
              variant="text"
              truncatedOnly
            >
              <span className="min-w-0 truncate text-xs text-faint">
                {session.pttBindLabel || t("settings.voicePttKeyNone")}
              </span>
            </Hint>
          </div>
        )}
      </div>

      <span className="w-px shrink-0 bg-border" />

      <div ref={middle.ref} className="flex min-w-0 flex-1 items-center">
        {micIssueTitle ? (
          <div className="flex min-w-0 flex-1 items-center gap-2 rounded-lg bg-warning/10 px-2 py-1">
            {isWide && (
              <AlertTriangle className="size-4 shrink-0 text-warning" />
            )}
            <div className="min-w-0 flex-1">
              <Hint content={t(micIssueTitle)} variant="text" truncatedOnly>
                <p className="truncate text-xs font-medium">
                  {t(micIssueTitle)}
                </p>
              </Hint>
              <Hint
                content={t(micIssueHintKey(session.micIssue))}
                variant="text"
                truncatedOnly
              >
                <p className="line-clamp-2 text-xs leading-4 text-muted-foreground">
                  {t(micIssueHintKey(session.micIssue))}
                </p>
              </Hint>
            </div>
            {session.micIssue === "denied" && hasMicSettings && (
              <BarAction
                label={t("voice.micOpenSettings")}
                icon={<Settings />}
                isWide={isWide}
                onClick={() => void api.os.openPrivacySettings("microphone")}
              />
            )}
            <BarAction
              label={t("voice.micRetry")}
              icon={<RotateCw />}
              isWide={isWide}
              onClick={() => void voiceRetryMic()}
            />
          </div>
        ) : alone ? (
          <div className="flex min-w-0 flex-1 items-center gap-2.5">
            {isWide &&
              participants.map((participant) => (
                <VoiceParticipantChip
                  key={participant.identity}
                  participant={participant}
                  face={participantFace(participant)}
                  canKick={false}
                  onKick={() => undefined}
                />
              ))}
            <div className="min-w-0 flex-1">
              <Hint
                content={t("voice.aloneTitle")}
                variant="text"
                truncatedOnly
              >
                <p className="truncate text-xs text-muted-foreground">
                  {t("voice.aloneTitle")}
                </p>
              </Hint>
              <Hint
                content={
                  roomKind === "direct"
                    ? t("voice.aloneDirectHint")
                    : t("voice.aloneHint")
                }
                variant="text"
                truncatedOnly
              >
                <p className="line-clamp-2 text-xs leading-4 text-faint">
                  {roomKind === "direct"
                    ? t("voice.aloneDirectHint")
                    : t("voice.aloneHint")}
                </p>
              </Hint>
            </div>
            {currentGroup && (
              <Hint content={t("groups.copyLink")}>
                <Button
                  size="icon"
                  variant="outline"
                  className="size-8 shrink-0"
                  onClick={() => void handleCopyInvite()}
                  aria-label={t("groups.copyLink")}
                >
                  <Link2 className="size-4" />
                </Button>
              </Hint>
            )}
          </div>
        ) : (
          <div
            className={cn(
              "min-w-0 flex-1",
              layout.mode === "full" && "flex items-center gap-1.5",
              layout.mode === "name" && "grid gap-x-1.5 gap-y-1",
              layout.mode === "face" && "flex items-center gap-1",
            )}
            style={
              layout.mode === "name"
                ? {
                    gridTemplateColumns: `repeat(${Math.ceil(layout.limit / ROSTER_NAME_ROWS)}, minmax(0, 1fr))`,
                  }
                : undefined
            }
          >
            {roster.visible.map((participant) => (
              <VoiceParticipantChip
                key={participant.identity}
                participant={participant}
                face={participantFace(participant)}
                canKick={canKickFromVoice(
                  currentGroup,
                  participant.identity,
                  selfId,
                )}
                mode={layout.mode}
                onKick={() =>
                  setKickTarget({
                    identity: participant.identity,
                    name: participant.name,
                  })
                }
              />
            ))}

            {roster.hidden > 0 && (
              <Popover>
                <PopoverTrigger asChild>
                  <button
                    type="button"
                    className="flex h-8 shrink-0 items-center rounded-lg bg-surface-3 px-2.5 text-xs text-muted-foreground tabular-nums transition-colors outline-none hover:bg-row-hover focus-visible:ring-2 focus-visible:ring-ring"
                    aria-label={t("voice.moreParticipants", {
                      count: roster.hidden,
                    })}
                  >
                    +{roster.hidden}
                  </button>
                </PopoverTrigger>
                <PopoverContent
                  align="end"
                  side="bottom"
                  className="w-56 p-1.5"
                >
                  <div className="flex flex-col gap-1">
                    {participants
                      .slice(participants.length - roster.hidden)
                      .map((participant) => (
                        <VoiceParticipantChip
                          key={participant.identity}
                          participant={participant}
                          face={participantFace(participant)}
                          canKick={canKickFromVoice(
                            currentGroup,
                            participant.identity,
                            selfId,
                          )}
                          className="w-full max-w-none flex-none"
                          onKick={() =>
                            setKickTarget({
                              identity: participant.identity,
                              name: participant.name,
                            })
                          }
                        />
                      ))}
                  </div>
                </PopoverContent>
              </Popover>
            )}
          </div>
        )}
      </div>

      <span className="w-px shrink-0 bg-border" />

      <div className="flex shrink-0 items-center gap-1.5">
        <div className="flex items-center gap-1">
          <LevelMeter
            level={
              micState === "live" || micState === "ptt-active" ? localLevel : 0
            }
          />
          <Hint content={micActionLabel}>
            <Button
              size="icon"
              variant={
                micState === "muted" || micState === "deafened"
                  ? "destructive"
                  : "outline"
              }
              className={cn(
                "relative size-8",
                micState === "ptt-active" && "ring-2 ring-success",
                micState === "broken" && "border-warning text-warning",
              )}
              onClick={() =>
                micState === "broken"
                  ? void voiceRetryMic()
                  : void voiceSetMicMuted(!session.isMicMuted)
              }
              aria-label={micActionLabel}
            >
              {session.isMicMuted ? (
                <MicOff className="size-4" />
              ) : (
                <Mic className="size-4" />
              )}
            </Button>
          </Hint>
        </div>

        <Hint
          content={session.isDeafened ? t("voice.undeafen") : t("voice.deafen")}
        >
          <Button
            size="icon"
            variant={session.isDeafened ? "destructive" : "outline"}
            className="size-8"
            onClick={() => void voiceSetDeafened(!session.isDeafened)}
            aria-label={
              session.isDeafened ? t("voice.undeafen") : t("voice.deafen")
            }
          >
            {session.isDeafened ? (
              <HeadphoneOff className="size-4" />
            ) : (
              <Headphones className="size-4" />
            )}
          </Button>
        </Hint>

        {pingButton}

        <Popover>
          <Hint content={t("settings.sections.voice")}>
            <PopoverTrigger asChild>
              <Button
                size="icon"
                variant="outline"
                className="size-8 shrink-0"
                aria-label={t("settings.sections.voice")}
              >
                <Settings2 className="size-4" />
              </Button>
            </PopoverTrigger>
          </Hint>
          <PopoverContent
            align="end"
            side="bottom"
            className="w-min max-w-md min-w-80 p-3"
          >
            <VoiceAudioPanel />
          </PopoverContent>
        </Popover>

        <Hint content={isWide ? undefined : t("voice.disconnect")}>
          <Button
            size={isWide ? "sm" : "icon-sm"}
            variant="destructive"
            className={cn("shrink-0", !isWide && "w-10")}
            onClick={() => void voiceDisconnect()}
            aria-label={t("voice.disconnect")}
          >
            <PhoneOff className={isWide ? "size-3.5" : "size-4"} />
            {isWide && t("voice.disconnect")}
          </Button>
        </Hint>
      </div>

      {kickTarget && (
        <Confirmation
          title={t(kickCopy.titleKey, {
            nickname: kickTarget.name,
            group: roomTitle,
            name: roomTitle,
          })}
          reversible={kickCopy.reversible}
          content={kickCopy.lineKeys.map((key) => ({
            text: t(key, {
              nickname: kickTarget.name,
              group: roomTitle,
              name: roomTitle,
            }),
          }))}
          buttons={[
            {
              text: t("common.cancel"),
              color: "secondary",
              onClick: () => setKickTarget(null),
            },
            {
              text: t(kickCopy.actionKey),
              color: kickCopy.actionColor,
              onClick: async () => {
                await handleKick(kickTarget.identity);
                setKickTarget(null);
              },
            },
          ]}
          onClose={() => setKickTarget(null)}
        />
      )}
    </section>
  );
}
