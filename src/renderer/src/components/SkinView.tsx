import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ISkinData } from "@/types/Skin";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { PhotoStudio } from "@renderer/features/skins/SkinDialogs";
import { SkinStage } from "@renderer/features/skins/SkinStage";
import type { StudioStart } from "@renderer/features/skins/studioStart";
import { Hint } from "@renderer/components/Hint";

export function SkinView({
  skinData,
  onClose,
  nickname,
}: {
  skinData: ISkinData;
  nickname?: string;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const [photoStart, setPhotoStart] = useState<StudioStart | null>(null);

  if (photoStart) return <PhotoStudio start={photoStart} onClose={onClose} />;

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent aria-describedby={undefined} className="sm:max-w-sm">
        <DialogHeader>
          <Hint
            content={nickname ?? t("skinView.title")}
            variant="text"
            truncatedOnly
          >
            <DialogTitle className="truncate">
              {nickname ?? t("skinView.title")}
            </DialogTitle>
          </Hint>
        </DialogHeader>

        <SkinStage
          className="h-[420px]"
          skinUrl={skinData.skin}
          capeUrl={skinData.cape}
          nickname={nickname}
          minHeight={360}
          onPhoto={setPhotoStart}
        />
      </DialogContent>
    </Dialog>
  );
}
