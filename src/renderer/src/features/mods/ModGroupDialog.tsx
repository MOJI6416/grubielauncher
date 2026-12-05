import { useState } from "react";
import { useTranslation } from "react-i18next";
import { FolderPen, FolderPlus } from "@/components/icons";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { normalizeGroupName } from "./modGroups";
import { Hint } from "@renderer/components/Hint";

const MOD_GROUP_FORM_ID = "mod-group-form";

export function ModGroupDialog({
  initialName,
  isRename,
  onSubmit,
  onClose,
}: {
  initialName: string;
  isRename: boolean;
  onSubmit: (name: string) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const [draft, setDraft] = useState(initialName);
  const name = normalizeGroupName(draft);
  const Icon = isRename ? FolderPen : FolderPlus;

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader className="min-w-0">
          <DialogTitle className="flex min-w-0 items-center gap-2">
            <Icon className="size-5 shrink-0" />
            <Hint
              content={t(
                isRename ? "modGroups.renameTitle" : "modGroups.createTitle",
              )}
              variant="text"
              truncatedOnly
            >
              <span className="truncate">
                {t(
                  isRename ? "modGroups.renameTitle" : "modGroups.createTitle",
                )}
              </span>
            </Hint>
          </DialogTitle>
          {!isRename && (
            <DialogDescription>{t("modGroups.explain")}</DialogDescription>
          )}
        </DialogHeader>

        <form
          id={MOD_GROUP_FORM_ID}
          className="flex flex-col gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            if (!name) return;
            onSubmit(name);
            onClose();
          }}
        >
          <Input
            autoFocus
            value={draft}
            maxLength={48}
            aria-label={t("modGroups.name")}
            placeholder={t("modGroups.namePlaceholder")}
            onChange={(event) => setDraft(event.target.value)}
          />
        </form>

        <DialogFooter>
          <Button type="button" variant="secondary" onClick={onClose}>
            {t("common.cancel")}
          </Button>
          <Button type="submit" form={MOD_GROUP_FORM_ID} disabled={!name}>
            {t(isRename ? "common.save" : "modGroups.create")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
