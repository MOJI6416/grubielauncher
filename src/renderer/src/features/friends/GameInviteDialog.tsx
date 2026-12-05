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
          <DialogDescription className="rounded-lg border bg-muted/30 p-3 text-sm leading-6 text-foreground">
            {t(text.messageKey, text.params)}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter className="gap-2">
          <Button variant="secondary" onClick={onClose} disabled={isJoining}>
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
