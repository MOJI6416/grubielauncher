import { ReactNode } from "react";
import { SquareTerminal } from "@/components/icons";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Hint } from "@renderer/components/Hint";
import { Panel } from "@renderer/components/layout/Panel";

export function ArgumentsShell({
  embedded,
  title,
  subtitle,
  onClose,
  onEscape,
  headerAction,
  footer,
  children,
}: {
  embedded: boolean;
  title: string;
  subtitle: string;
  onClose: () => void;
  onEscape?: () => boolean;
  headerAction?: ReactNode;
  footer?: ReactNode;
  children: ReactNode;
}) {
  if (embedded) {
    return (
      <Panel
        title={title}
        action={headerAction}
        className="h-full"
        bodyClassName="flex flex-col"
      >
        <div className="flex min-h-0 flex-1 flex-col">{children}</div>
        {footer}
      </Panel>
    );
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent
        aria-describedby={undefined}
        className="gap-0 overflow-hidden p-0 sm:max-w-2xl"
        onClick={(event) => event.stopPropagation()}
        onEscapeKeyDown={(event) => {
          if (onEscape?.()) event.preventDefault();
        }}
      >
        <DialogHeader className="gap-1 border-b border-border px-4 py-3 pr-12">
          <DialogTitle className="flex min-w-0 items-center gap-2 text-sm">
            <SquareTerminal className="size-4 shrink-0 text-faint" />
            <Hint content={title} variant="text" truncatedOnly>
              <span className="min-w-0 flex-1 truncate">{title}</span>
            </Hint>
          </DialogTitle>
          <p className="text-xs text-muted-foreground">{subtitle}</p>
        </DialogHeader>

        <div className="flex max-h-[58vh] flex-col overflow-y-auto pt-3">
          {children}
        </div>
        {footer}
      </DialogContent>
    </Dialog>
  );
}
