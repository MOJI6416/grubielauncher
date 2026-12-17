import type { MouseEvent, ReactNode } from "react";
import { useTranslation } from "react-i18next";
import {
  ChevronDown,
  CircleCheck,
  Info,
  Loader2,
  OctagonX,
  TriangleAlert,
  X,
} from "@/components/icons";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { Hint } from "@renderer/components/Hint";

export type ToastTone = "success" | "info" | "warning" | "error" | "progress";

export interface ToastAction {
  label: string;
  onClick: (event: MouseEvent<HTMLButtonElement>) => void;
}

export interface ToastCardProps {
  toastKey: string;
  tone: ToastTone;
  title: string;
  subject?: string;
  description?: ReactNode;
  details?: string;
  icon?: ReactNode;
  action?: ToastAction;
  cancel?: ToastAction;
  progress?: number;
  count: number;
  expanded: boolean;
  dismissible: boolean;
  onExpand: () => void;
  onCopy: () => void;
  onClose: () => void;
}

const TONE_ICON: Record<ToastTone, ReactNode> = {
  success: <CircleCheck className="size-4 text-success" />,
  info: <Info className="size-4 text-info" />,
  warning: <TriangleAlert className="size-4 text-warning" />,
  error: <OctagonX className="size-4 text-destructive" />,
  progress: <Loader2 className="size-4 animate-spin text-muted-foreground" />,
};

function TruncatedLine({
  text,
  className,
}: {
  text: ReactNode;
  className: string;
}) {
  return (
    <Hint content={text} variant="text" truncatedOnly>
      <p className={cn("truncate", className)}>{text}</p>
    </Hint>
  );
}

export function ToastCard({
  toastKey,
  tone,
  title,
  subject,
  description,
  details,
  icon,
  action,
  cancel,
  progress,
  count,
  expanded,
  dismissible,
  onExpand,
  onCopy,
  onClose,
}: ToastCardProps) {
  const { t } = useTranslation();

  const run = (handler: ToastAction) => (event: MouseEvent<HTMLButtonElement>) => {
    handler.onClick(event);
    if (!event.defaultPrevented) onClose();
  };

  const showDetails = Boolean(details) && !expanded;
  const value =
    typeof progress === "number"
      ? Math.round(Math.min(1, Math.max(0, progress)) * 100)
      : null;

  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      aria-atomic="true"
      data-toast-key={toastKey}
      data-dismissible={dismissible}
      data-tone={tone}
      className={cn(
        "group/card surface-glass relative flex min-h-11 min-w-0 max-w-(--width) items-center gap-2.5 overflow-visible rounded-xl py-2 pr-2 pl-3 text-popover-foreground",
        expanded ? "w-(--width) items-start" : "w-fit",
        !action && !cancel && !showDetails && "pr-3.5",
      )}
    >
      <span className={cn("flex size-4 shrink-0 items-center justify-center", expanded && "mt-0.5")}>
        {icon ?? TONE_ICON[tone]}
      </span>

      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex min-w-0 items-baseline gap-1.5">
          <TruncatedLine
            text={title}
            className="max-w-full shrink-0 text-sm leading-5 font-medium"
          />
          {subject && (
            <TruncatedLine
              text={subject}
              className="min-w-0 text-body leading-5 text-muted-foreground"
            />
          )}
          {count > 1 && (
            <span className="shrink-0 rounded-md bg-float-hover px-1 text-xs leading-4 tabular-nums text-muted-foreground">
              ×{count}
            </span>
          )}
        </div>
        {description && (
          <TruncatedLine
            text={description}
            className="text-xs leading-4 text-muted-foreground"
          />
        )}
        {value !== null && (
          <span className="mt-1.5 h-1 overflow-hidden rounded-full bg-foreground/10">
            <span
              className="block h-full rounded-full bg-info transition-[width] duration-(--dur) ease-swift"
              style={{ width: `${value}%` }}
            />
          </span>
        )}
        {expanded && details && (
          <div className="mt-2 flex flex-col items-start gap-2">
            <p className="max-h-36 w-full overflow-y-auto text-xs leading-4 break-words whitespace-pre-line text-muted-foreground">
              {details}
            </p>
            <Button size="xs" variant="ghost" onClick={onCopy}>
              {t("common.copy")}
            </Button>
          </div>
        )}
      </div>

      {(action || cancel || showDetails) && (
        <div className="flex shrink-0 items-center gap-1">
          {cancel && (
            <Button
              size="xs"
              variant="ghost"
              className="bg-transparent text-muted-foreground"
              onClick={run(cancel)}
            >
              {cancel.label}
            </Button>
          )}
          {showDetails && (
            <Hint content={t("toast.details")}>
              <Button
                size="icon-xs"
                variant="ghost"
                className="text-muted-foreground hover:text-foreground"
                aria-label={t("toast.details")}
                aria-expanded={false}
                onClick={onExpand}
              >
                <ChevronDown />
              </Button>
            </Hint>
          )}
          {action && (
            <Button size="xs" variant="ghost" onClick={run(action)}>
              {action.label}
            </Button>
          )}
        </div>
      )}

      {dismissible && (
        <Hint content={t("common.close")}>
          <button
            type="button"
            aria-label={t("common.close")}
            onClick={onClose}
            className="surface-glass absolute -top-2 -right-2 flex size-5 items-center justify-center rounded-full text-muted-foreground opacity-0 transition-opacity duration-(--dur-fast) group-hover/card:opacity-100 group-focus-within/card:opacity-100 hover:text-foreground focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60"
          >
            <X className="size-3" />
          </button>
        </Hint>
      )}
    </div>
  );
}
