import { Children, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { ChevronLeft, ChevronRight, Lock, RotateCcw } from "@/components/icons";
import { cn } from "@/lib/utils";
import type { IconComponent } from "@/components/icons";
import { Label } from "@/components/ui/label";
import { Hint } from "@renderer/components/Hint";
import { useRedact } from "@renderer/features/streamer/streamerMode";
import { highlightParts } from "./search";
import { Panel } from "@renderer/components/layout/Panel";
import { HelpHint } from "@renderer/components/layout/HelpHint";

export function Highlighted({ text, query }: { text: string; query: string }) {
  if (!query) return <>{text}</>;

  return (
    <>
      {highlightParts(text, query).map((part, index) =>
        part.hit ? (
          <mark
            key={index}
            className="rounded-[2px] bg-primary-soft text-foreground"
          >
            {part.text}
          </mark>
        ) : (
          <span key={index}>{part.text}</span>
        ),
      )}
    </>
  );
}

export function LockedNote({
  reason,
  className,
}: {
  reason: string;
  className?: string;
}) {
  return (
    <p
      className={cn(
        "flex items-start gap-1.5 text-xs leading-snug text-muted-foreground",
        className,
      )}
    >
      <Lock className="mt-px size-3 shrink-0 text-faint" />
      <span className="min-w-0">{reason}</span>
    </p>
  );
}

export function SubViewHeader({
  parent,
  title,
  onBack,
  aside,
}: {
  parent: string;
  title: string;
  onBack: () => void;
  aside?: ReactNode;
}) {
  return (
    <div className="mb-2 flex h-7 min-w-0 items-center gap-1 px-0.5">
      <button
        type="button"
        onClick={onBack}
        className="-ml-1 flex h-7 shrink-0 items-center gap-1 rounded-md pr-1.5 pl-1 text-sm text-muted-foreground transition-colors hover:bg-row-hover hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
      >
        <ChevronLeft className="size-3.5" />
        {parent}
      </button>
      <ChevronRight aria-hidden className="size-3.5 shrink-0 text-faint" />
      <Hint content={title} variant="text" truncatedOnly>
        <h3 className="min-w-0 truncate text-sm font-medium text-foreground">
          {title}
        </h3>
      </Hint>
      {aside && (
        <div className="ml-auto flex min-w-0 shrink items-center gap-2 pl-3">
          {aside}
        </div>
      )}
    </div>
  );
}

export function SettingsGroup({
  title,
  icon,
  hint,
  entry,
  lockedReason,
  children,
  className,
}: {
  title?: ReactNode;
  icon?: IconComponent;
  hint?: string;
  entry?: string;
  lockedReason?: string;
  children: ReactNode;
  className?: string;
}) {
  if (Children.toArray(children).length === 0) return null;

  return (
    <Panel
      data-settings-entry={entry}
      icon={icon}
      title={
        title ? (
          <span className="flex min-w-0 items-center gap-1.5">
            <span className="truncate">{title}</span>
            {hint && <HelpHint content={hint} />}
          </span>
        ) : undefined
      }
      className={cn(
        "shrink-0 scroll-my-3 transition-shadow data-[flash]:ring-2 data-[flash]:ring-primary/50",
        className,
      )}
    >
      {lockedReason && (
        <LockedNote reason={lockedReason} className="px-4 pb-2" />
      )}
      <div
        inert={Boolean(lockedReason)}
        className={cn("divide-y divide-border", lockedReason && "opacity-60")}
      >
        {children}
      </div>
    </Panel>
  );
}

export function SettingRow({
  title,
  hint,
  danger,
  htmlFor,
  control,
  changed,
  onReset,
  query = "",
  disabled,
  entry,
  lockedReason,
  children,
}: {
  title: string;
  hint?: string;
  danger?: string;
  htmlFor?: string;
  control?: ReactNode;
  changed?: boolean;
  onReset?: () => void;
  query?: string;
  disabled?: boolean;
  entry?: string;
  lockedReason?: string;
  children?: ReactNode;
}) {
  const { t } = useTranslation();
  const locked = Boolean(lockedReason);

  return (
    <div
      data-settings-entry={entry}
      className={cn(
        "group/row scroll-my-3 px-4 py-2.5 transition-colors data-[flash]:bg-primary-soft",
        disabled && "opacity-60",
      )}
    >
      <div className="flex min-h-8 items-center justify-between gap-4">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            {changed && (
              <Hint content={t("settings.changed")}>
                <span
                  aria-label={t("settings.changed")}
                  className="size-1.5 shrink-0 rounded-full bg-info"
                />
              </Hint>
            )}
            <Label
              htmlFor={htmlFor}
              className="min-w-0 text-sm font-medium text-foreground"
            >
              <span className="min-w-0">
                <Highlighted text={title} query={query} />
              </span>
            </Label>
            {changed && onReset && (
              <Hint content={t("settings.resetOne")}>
                <button
                  type="button"
                  onClick={onReset}
                  aria-label={t("settings.resetOne")}
                  className="flex size-5 shrink-0 items-center justify-center rounded-md text-faint opacity-0 transition-opacity group-hover/row:opacity-100 hover:text-foreground focus-visible:opacity-100"
                >
                  <RotateCcw className="size-3" />
                </button>
              </Hint>
            )}
          </div>
          {hint && (
            <p className="mt-0.5 text-xs leading-snug text-muted-foreground">
              <Highlighted text={hint} query={query} />
            </p>
          )}
          {danger && (
            <p className="mt-0.5 text-xs leading-snug text-destructive">
              {danger}
            </p>
          )}
          {lockedReason && (
            <LockedNote reason={lockedReason} className="mt-1" />
          )}
        </div>
        {control && (
          <div
            inert={locked}
            className={cn("shrink-0", locked && "opacity-50")}
          >
            {control}
          </div>
        )}
      </div>
      {children && (
        <div inert={locked} className={cn("mt-2.5", locked && "opacity-50")}>
          {children}
        </div>
      )}
    </div>
  );
}

export function PathRow({
  label,
  path,
  onOpen,
}: {
  label: string;
  path: string;
  onOpen: () => void;
}) {
  const { t } = useTranslation();
  const redact = useRedact();
  const shown = redact.path(path);

  return (
    <Hint content={shown || undefined} variant="text" wrapperClassName="w-full">
      <button
        type="button"
        onClick={onOpen}
        disabled={!path}
        className="flex w-full items-center gap-3 px-4 py-2 text-left transition-colors hover:bg-row-hover disabled:cursor-not-allowed disabled:opacity-50"
      >
        <span className="w-24 shrink-0 text-sm text-foreground">{label}</span>
        <span className="min-w-0 flex-1 truncate font-mono text-xs text-faint">
          {shown || "—"}
        </span>
        <span className="shrink-0 text-xs text-muted-foreground">
          {t("settings.folders.open")}
        </span>
      </button>
    </Hint>
  );
}
