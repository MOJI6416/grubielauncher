import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Loader2 } from "@/components/icons";
import { GameInvite } from "@/types/GameInvite";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { acceptGameInvite } from "./acceptGameInvite";
import { describeIncomingInvite } from "./gameInvite";
import { formatRelative } from "@renderer/utilities/date";
import { useRedact } from "@renderer/features/streamer/streamerMode";

export function GameInviteDialog({
  invite,
  onClose,
}: {
  invite: GameInvite;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const [isJoining, setIsJoining] = useState(false);
  const text = describeIncomingInvite(invite, useRedact().active);
  const sentAt = formatRelative(new Date(invite.createdAt));

  const join = async () => {
    if (isJoining) return;

    setIsJoining(true);
    try {
      onClose();
      await acceptGameInvite(invite);
    } finally {
      setIsJoining(false);
    }
  };

  return (
    <Dialog
      open={true}
      onOpenChange={(open) => {
        if (!open && !isJoining) onClose();
      }}
    >
      <DialogContent
        className="sm:max-w-md"
        onPointerDownOutside={(event) => {
          if (isJoining) event.preventDefault();
        }}
        onEscapeKeyDown={(event) => {
          if (isJoining) event.preventDefault();
        }}
      >
        <DialogHeader>
          <DialogTitle>{t("friends.gameInviteTitle")}</DialogTitle>
          <DialogDescription>
            {t(text.messageKey, text.params)}
          </DialogDescription>
          {sentAt && (
            <p className="text-xs text-faint">
              {t("friends.gameInviteSent", { value: sentAt })}
            </p>
          )}
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={isJoining}>
            {t("common.close")}
          </Button>
          <Button disabled={isJoining} onClick={join}>
            {isJoining && <Loader2 className="animate-spin" />}
            {t("friends.gameInviteJoin")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
