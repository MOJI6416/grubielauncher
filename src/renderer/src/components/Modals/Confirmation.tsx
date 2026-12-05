import { ReactNode, useMemo, useState, useRef } from "react";
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { useTranslation } from "react-i18next";
import { Loader2, RotateCcw, TriangleAlert } from "@/components/icons";
import { cn } from "@/lib/utils";
import { ConfirmationTone, orderButtons, resolveTone } from "./confirmationLayout";

type Tone = ConfirmationTone;

const LINE_TONE: Record<string, string> = {
  danger: "text-destructive",
  warning: "text-warning",
  success: "text-success",
};

export function Confirmation({
  onClose,
  title,
  content,
  buttons,
  reversible,
  children,
  wide = false,
}: {
  onClose: () => void;
  title: string;
  children?: ReactNode;
  reversible?: boolean;
  wide?: boolean;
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
    <AlertDialog
      open
      onOpenChange={(open) => {
        if (open || isBusy) return;
        onClose();
      }}
    >
      <AlertDialogContent
        className={cn(
          "flex min-w-0 flex-col gap-0 overflow-hidden p-0",
          wide
            ? "data-[size=default]:max-w-[calc(100%-2rem)] data-[size=default]:sm:max-w-2xl"
            : "data-[size=default]:max-w-sm data-[size=default]:sm:max-w-md",
        )}
        onEscapeKeyDown={(event) => {
          if (isBusy) event.preventDefault();
        }}
        onOpenAutoFocus={(event) => {
          if (!defaultRef.current) return;

          event.preventDefault();
          defaultRef.current.focus();
        }}
      >
        <div className="grid min-h-0 min-w-0 gap-4 overflow-y-auto px-5 pt-5 [overflow-wrap:anywhere]">
          <div className="grid min-w-0 gap-1.5">
            <AlertDialogTitle className="text-base leading-6 font-semibold">
              {title}
            </AlertDialogTitle>

            {content.map((item, index) =>
              index === 0 ? (
                <AlertDialogDescription
                  key={index}
                  className={cn(
                    "text-body text-wrap",
                    LINE_TONE[item.color ?? ""] ?? "text-muted-foreground",
                  )}
                >
                  {item.text}
                </AlertDialogDescription>
              ) : (
                <p
                  key={index}
                  className={cn(
                    "text-body",
                    LINE_TONE[item.color ?? ""] ?? "text-muted-foreground",
                  )}
                >
                  {item.text}
                </p>
              ),
            )}
          </div>

          {children && <div className="grid min-w-0 gap-2.5">{children}</div>}

          {reversible !== undefined && (
            <p
              className={cn(
                "flex items-center gap-1.5 text-xs",
                reversible ? "text-faint" : "text-destructive",
              )}
            >
              {reversible ? (
                <RotateCcw className="size-3.5 shrink-0" />
              ) : (
                <TriangleAlert className="size-3.5 shrink-0" />
              )}
              {t(reversible ? "common.reversible" : "common.irreversible")}
            </p>
          )}
        </div>

        <div className="flex min-w-0 shrink-0 flex-wrap justify-end gap-2 px-5 pt-5 pb-5">
          {slots.map((slot, position) => (
            <Button
              key={slot.index}
              ref={position === defaultPosition ? defaultRef : undefined}
              variant={slot.variant}
              className="h-auto min-h-9 max-w-full whitespace-normal [overflow-wrap:anywhere]"
              disabled={isBusy && activeBtn !== slot.index}
              onClick={() => void press(slot.index)}
            >
              {(slot.button.loading || activeBtn === slot.index) && (
                <Loader2 className="animate-spin" />
              )}
              {slot.button.text}
            </Button>
          ))}
        </div>
      </AlertDialogContent>
    </AlertDialog>
  );
}
