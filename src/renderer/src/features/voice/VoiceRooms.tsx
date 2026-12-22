import { getDefaultStore } from "jotai";
import type { TFunction } from "i18next";
import { Headphones, Loader2, PhoneOff } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { IGroup } from "@/types/Voice";
import { AccountHead } from "@renderer/features/accounts/AccountHead";
import { useFaceLookup } from "@renderer/features/accounts/faceDirectory";
import { Hint } from "@renderer/components/Hint";
import { accountAtom, openGroupChatIdAtom } from "@renderer/stores/atoms";
import { navigate } from "@renderer/navigation/navigate";
import { showFailureToast } from "@renderer/utilities/failures";
import { voiceConnect, voiceDisconnect } from "@renderer/utilities/voiceClient";
import { voiceJoinErrorKey } from "./errors";
import { groupInitials, type GroupListEntry } from "./groupList";
import type { VoiceIntent } from "./micIntent";
import { splitOverflow } from "./participants";

const api = window.api;
const MAX_FACES = 5;

export async function joinGroupVoice(
  group: Pick<IGroup, "_id" | "name" | "isOwner">,
  t: TFunction,
  intent?: VoiceIntent,
): Promise<boolean> {
  const accessToken = getDefaultStore().get(accountAtom)?.accessToken;
  if (!accessToken) return false;

  try {
    const grant = await api.backend.groupJoinVoice(accessToken, group._id);
    if (!grant) {
      showFailureToast(t("groups.joinError"), undefined, {
        subject: group.name,
        channels: ["backend:groupJoinVoice"],
      });
      return false;
    }
    return await voiceConnect(grant, {
      roomId: group._id,
      roomName: group.name,
      isRoomOwner: group.isOwner,
      intent,
    });
  } catch (error) {
    showFailureToast(t(voiceJoinErrorKey(error)), error, {
      subject: group.name,
      context: { side: "grubie" },
    });
    return false;
  }
}

export function VoiceJoinButton({
  isActiveRoom,
  isBusy,
  onJoin,
  compact = false,
  className,
  t,
}: {
  isActiveRoom: boolean;
  isBusy: boolean;
  onJoin: () => void;
  compact?: boolean;
  className?: string;
  t: TFunction;
}) {
  const label = isActiveRoom ? t("voice.disconnect") : t("groups.join");
  const icon = isBusy ? (
    <Loader2 className="size-3.5 animate-spin" />
  ) : isActiveRoom ? (
    <PhoneOff className="size-3.5" />
  ) : (
    <Headphones className="size-3.5" />
  );

  if (compact) {
    return (
      <Hint content={isBusy ? undefined : label}>
        <Button
          size="icon-sm"
          variant={isActiveRoom ? "ghost" : "secondary"}
          className={cn("size-7", isActiveRoom && "text-destructive", className)}
          disabled={isBusy}
          aria-label={label}
          onClick={isActiveRoom ? () => void voiceDisconnect() : onJoin}
        >
          {icon}
        </Button>
      </Hint>
    );
  }

  return (
    <Button
      size="sm"
      variant={isActiveRoom ? "outline" : "secondary"}
      className={cn("h-7 shrink-0", isActiveRoom && "text-destructive", className)}
      disabled={isBusy}
      onClick={isActiveRoom ? () => void voiceDisconnect() : onJoin}
    >
      {icon}
      {label}
    </Button>
  );
}

export function openGroupChat(groupId: string) {
  getDefaultStore().set(openGroupChatIdAtom, groupId);
  navigate({ name: "people", section: "groups" });
}

export function VoiceRoomRow({
  entry,
  t,
}: {
  entry: GroupListEntry;
  t: TFunction;
}) {
  const faceOf = useFaceLookup();
  const { group, voiceCount, voiceIdentities, isActiveRoom } = entry;
  const faces = splitOverflow(
    voiceIdentities
      .map((identity) =>
        group.members.find((member) => member._id === identity),
      )
      .filter((member) => member !== undefined),
    MAX_FACES,
  );
  const names = faces.visible.map((member) => member.nickname).join(", ");

  return (
    <button
      type="button"
      className={cn(
        "flex h-13 w-full min-w-0 items-center gap-3 rounded-xl px-2 text-left transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring",
        isActiveRoom ? "bg-row-selected" : "hover:bg-row-hover",
      )}
      onClick={() => openGroupChat(group._id)}
    >
      <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-surface-3 text-xs font-semibold text-muted-foreground">
        {groupInitials(group.name)}
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <Hint content={group.name} variant="text" truncatedOnly>
          <span className="min-w-0 truncate text-sm font-medium text-foreground">
            {group.name}
          </span>
        </Hint>
        <span className="truncate text-xs text-success">
          {t("voice.inVoiceCount", { count: voiceCount })}
        </span>
      </span>
      <span
        role="img"
        aria-label={names}
        className="flex shrink-0 items-center -space-x-1.5"
      >
        {faces.visible.map((member) => (
          <AccountHead
            key={member._id}
            account={faceOf(member)}
            size={24}
            className="ring-2 ring-surface-2"
          />
        ))}
        {faces.hidden > 0 && (
          <span className="flex size-6 items-center justify-center rounded-md bg-surface-3 text-2xs text-muted-foreground tabular-nums ring-2 ring-surface-2">
            +{faces.hidden}
          </span>
        )}
      </span>
    </button>
  );
}
