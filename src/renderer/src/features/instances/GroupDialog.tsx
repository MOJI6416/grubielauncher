import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Hint } from "@renderer/components/Hint";
import { Input } from "@/components/ui/input";
import {
  assignToGroup,
  createGroup,
  renameGroup,
} from "@/shared/instancesFile";
import { updateInstancesFile } from "./instancesStore";
import { nextGroupId } from "./selectors";

const GROUP_FORM_ID = "instance-group-form";

export function GroupDialog({
  group,
  memberKey,
  onClose,
}: {
  group?: { id: string; name: string } | null;
  memberKey?: string;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState(group?.name ?? "");
  const { t } = useTranslation();

  const submit = () => {
    const name = draft.trim();
    if (!name) return;

    updateInstancesFile((file) => {
      if (group) return renameGroup(file, group.id, name);

      const id = nextGroupId(file.groups.map((item) => item.id));
      const next = createGroup(file, id, name);
      return memberKey ? assignToGroup(next, memberKey, id) : next;
    });
    onClose();
  };

  const title = group
    ? t("versions.groups.rename")
    : t("versions.groups.create");
  const action = group ? t("common.save") : t("common.add");

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:w-min sm:max-w-md sm:min-w-sm">
        <DialogHeader className="min-w-0">
          <DialogTitle className="min-w-0">
            <Hint content={title} variant="text" truncatedOnly>
              <span className="block truncate">{title}</span>
            </Hint>
          </DialogTitle>
        </DialogHeader>

        <form
          id={GROUP_FORM_ID}
          className="flex flex-col gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            submit();
          }}
        >
          <Input
            autoFocus
            value={draft}
            placeholder={t("versions.groups.placeholder")}
            onChange={(event) => setDraft(event.target.value)}
          />
          {!group && !memberKey && (
            <p className="text-xs text-muted-foreground">
              {t("versions.groups.hint")}
            </p>
          )}
        </form>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>
            {t("common.cancel")}
          </Button>
          <Button type="submit" form={GROUP_FORM_ID} disabled={!draft.trim()}>
            {action}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
