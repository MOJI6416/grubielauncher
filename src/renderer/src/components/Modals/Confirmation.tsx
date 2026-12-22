import { ReactNode, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Loader2 } from "@/components/icons";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { ConfirmationTone, orderButtons, resolveTone } from "./confirmationLayout";

type Tone = ConfirmationTone;

const LINE_TONE: Record<string, string> = {
  danger: "text-destructive",
  warning: "text-warning",
  success: "text-success",
};

function lineTone(color?: Tone): string {
  return LINE_TONE[color ?? ""] ?? "text-muted-foreground";
}

export function Confirmation({
  onClose,
  title,
  content,
  buttons,
  reversible,
  closable = false,
  children,
}: {
  onClose: () => void;
  title: string;
  children?: ReactNode;
  reversible?: boolean;
  closable?: boolean;
  content: {
    text: string;
    color?: Tone;
  }[];
  buttons: {
    text: string;
    color?: Tone;
    loading?: boolean;
    onClick: () => Promise<void> | void;
  }[];
}) {
  const { t } = useTranslation();

  const [activeBtn, setActiveBtn] = useState<number | null>(null);
  const defaultRef = useRef<HTMLButtonElement | null>(null);

  const isBusy = useMemo(
    () => activeBtn !== null || buttons.some((b) => !!b.loading),
    [activeBtn, buttons],
  );

  const tone = useMemo(() => resolveTone(content, buttons), [content, buttons]);
  const slots = useMemo(() => orderButtons(buttons), [buttons]);

  const isDangerous = tone === "danger" || tone === "warning";
  const framed = Boolean(children);

  const defaultPosition = slots.findIndex((slot, position) =>
    isDangerous ? position === 0 && !slot.isPrimary : slot.isPrimary,
  );

  const press = async (index: number) => {
    if (isBusy) return;

    try {
      setActiveBtn(index);
      await buttons[index].onClick();
    } finally {
      setActiveBtn(null);
    }
  };

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (open || isBusy) return;
        onClose();
      }}
    >
      <DialogContent
        role="alertdialog"
        framed={framed}
        showCloseButton={closable}
        {...(content.length === 0 ? { "aria-describedby": undefined } : {})}
        onPointerDownOutside={(event) => event.preventDefault()}
        onInteractOutside={(event) => event.preventDefault()}
        onEscapeKeyDown={(event) => {
          if (isBusy) event.preventDefault();
        }}
        onOpenAutoFocus={(event) => {
          if (!defaultRef.current) return;

          event.preventDefault();
          defaultRef.current.focus();
        }}
      >
        <DialogHeader className="min-w-0 [overflow-wrap:anywhere]">
          <DialogTitle className={closable ? undefined : "pr-0"}>
            {title}
          </DialogTitle>

          {content.map((item, index) =>
            index === 0 ? (
              <DialogDescription
                key={index}
                className={cn("text-wrap", lineTone(item.color))}
              >
                {item.text}
              </DialogDescription>
            ) : (
              <p key={index} className={cn("text-body", lineTone(item.color))}>
                {item.text}
              </p>
            ),
          )}

          {reversible !== undefined && (
            <p
              className={cn(
                "pt-1 text-xs leading-snug",
                reversible ? "text-faint" : "text-destructive",
              )}
            >
              {t(reversible ? "common.reversible" : "common.irreversible")}
            </p>
          )}
        </DialogHeader>

        {children && (
          <DialogBody className="grid gap-2.5 [overflow-wrap:anywhere]">
            {children}
          </DialogBody>
        )}

        <DialogFooter className="flex-wrap">
          {slots.map((slot, position) => (
            <Button
              key={slot.index}
              ref={position === defaultPosition ? defaultRef : undefined}
              variant={slot.variant}
              className="max-w-full"
              disabled={isBusy && activeBtn !== slot.index}
              onClick={() => void press(slot.index)}
            >
              {(slot.button.loading || activeBtn === slot.index) && (
                <Loader2 className="animate-spin" />
              )}
              {slot.button.text}
            </Button>
          ))}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
