import { useAtomValue } from "jotai";
import { useTranslation } from "react-i18next";
import { Loader2, MessageSquare, UserPlus, Users } from "@/components/icons";
import { Button } from "@/components/ui/button";
import type { parseGroupInviteMessage } from "@/types/IMessage";
import { Hint } from "@renderer/components/Hint";
import { useRedact } from "@renderer/features/streamer/streamerMode";
import { groupsAtom } from "@renderer/stores/atoms";
import { findGroupByCode } from "@renderer/utilities/groupJoin";

export function GroupInviteCard({
  invite,
  joiningCode,
  onAccept,
}: {
  invite: ReturnType<typeof parseGroupInviteMessage>;
  joiningCode: string | null;
  onAccept?: (code: string) => void;
}) {
  const { t } = useTranslation();
  const redact = useRedact();
  const groups = useAtomValue(groupsAtom);
  const joined = findGroupByCode(groups, invite?.code);

  const title = joined?.name || invite?.name || t("friends.chatGroupInvite");
  const note = joined
    ? t("groups.alreadyJoined")
    : invite?.name
      ? t("friends.chatGroupInvite")
      : redact.value(invite?.code ?? "");
  const action = joined
    ? t("friends.openChat")
    : t("friends.chatGroupInviteJoin");
  const isBusy = joiningCode !== null;

  return (
    <div className="flex w-fit max-w-full items-center gap-2 rounded-lg border border-border bg-surface-3 px-2 py-2 text-xs">
      <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-info/15">
        <Users className="size-4 text-info" />
      </span>
      <div className="min-w-0 flex-1">
        <Hint content={title} variant="text" truncatedOnly>
          <p className="truncate">{title}</p>
        </Hint>
        <Hint content={note} variant="text" truncatedOnly>
          <p className="truncate text-xs text-muted-foreground">{note}</p>
        </Hint>
      </div>
      {invite && onAccept && (
        <Hint content={isBusy ? undefined : action}>
          <Button
            size="icon-sm"
            variant="outline"
            className="shrink-0"
            disabled={isBusy}
            aria-label={action}
            onClick={() => onAccept(invite.code)}
          >
            {joiningCode === invite.code ? (
              <Loader2 className="size-4 animate-spin" />
            ) : joined ? (
              <MessageSquare className="size-4" />
            ) : (
              <UserPlus size={18} />
            )}
          </Button>
        </Hint>
      )}
    </div>
  );
}
