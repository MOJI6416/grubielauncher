import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import {
  Ban,
  ChevronRight,
  CircleAlert,
  CircleDashed,
  Link2,
  Package,
  Puzzle,
} from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { Hint } from "@renderer/components/Hint";
import { ProjectIcon } from "./ProjectIcon";
import { displayTitle } from "./titles";
import {
  DEPENDENCY_GROUPS,
  type DependencyGroup,
  type DependencyRow,
} from "./dependencyRows";

const GROUP_ICONS: Record<DependencyGroup, ReactNode> = {
  required: <Link2 />,
  optional: <CircleDashed />,
  incompatible: <Ban />,
  requiredBy: <Puzzle />,
};

const GROUP_TITLES: Record<DependencyGroup, string> = {
  required: "modManager.relations.requires",
  optional: "modManager.relations.optional",
  incompatible: "modManager.relations.conflicts",
  requiredBy: "modManager.relations.requiredBy",
};

function stateTone(row: DependencyRow): string {
  if (row.state === "installed") {
    return row.group === "incompatible" ? "text-destructive" : "text-success";
  }
  if (row.state === "willInstall") return "text-info";
  if (row.state === "missing" && row.group === "required") return "text-warning";
  return "text-faint";
}

function DependencyLine({
  row,
  disabled,
  onOpen,
}: {
  row: DependencyRow;
  disabled: boolean;
  onOpen?: (row: DependencyRow) => void;
}) {
  const { t } = useTranslation();
  const title = displayTitle(row.title);
  const canOpen = Boolean(onOpen) && row.state !== "embedded" && Boolean(row.project || row.installed);
  const state =
    row.state === "installed"
      ? t("modManager.installed")
      : row.state === "willInstall"
        ? t("modManager.relations.willInstall")
        : row.state === "embedded"
          ? t("modManager.relations.embedded")
          : t("modManager.relations.notInstalled");

  const content = (
    <>
      <div className="flex size-8 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-surface-3 text-faint">
        <ProjectIcon
          src={row.iconUrl}
          size={32}
          fallback={<Package className="size-4" />}
        />
      </div>
      <div className="flex min-w-0 flex-1 flex-col">
        <Hint
          content={row.title}
          variant="text"
          truncatedOnly={title === row.title}
        >
          <span
            className={cn(
              "truncate text-body text-foreground",
              row.state === "embedded" && "font-mono text-xs",
            )}
          >
            {title}
          </span>
        </Hint>
        <span className={cn("truncate text-xs", stateTone(row))}>{state}</span>
      </div>
      {canOpen && <ChevronRight className="size-4 shrink-0 text-faint" />}
    </>
  );

  return canOpen ? (
    <button
      type="button"
      disabled={disabled}
      className="-mx-1.5 flex h-11 min-w-0 items-center gap-2.5 rounded-lg px-1.5 text-left transition-colors hover:bg-surface-3 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:opacity-60"
      onClick={() => onOpen?.(row)}
    >
      {content}
    </button>
  ) : (
    <div className="flex h-11 min-w-0 items-center gap-2.5">{content}</div>
  );
}

export function ModDependencies({
  rows,
  isScanning,
  error,
  disabled,
  onRetry,
  onOpen,
}: {
  rows: DependencyRow[];
  isScanning: boolean;
  error: boolean;
  disabled: boolean;
  onRetry: () => void;
  onOpen?: (row: DependencyRow) => void;
}) {
  const { t } = useTranslation();

  return (
    <div className="flex flex-col gap-4">
      {error && (
        <div className="flex items-center gap-2 text-body text-muted-foreground">
          <CircleAlert className="size-4 shrink-0 text-destructive" />
          <span className="min-w-0 flex-1">
            {t("modManager.dependenciesFailed")}
          </span>
          <Button size="xs" variant="outline" onClick={onRetry}>
            {t("common.retry")}
          </Button>
        </div>
      )}

      {DEPENDENCY_GROUPS.map((group) => {
        const items = rows.filter((row) => row.group === group);
        if (items.length === 0) return null;
        return (
          <section key={group} className="flex flex-col gap-0.5">
            <h4 className="flex h-7 items-center gap-1.5 text-sm font-semibold text-foreground [&>svg]:size-4 [&>svg]:shrink-0 [&>svg]:text-muted-foreground">
              {GROUP_ICONS[group]}
              {t(GROUP_TITLES[group])}
              <span className="text-xs font-normal text-faint tabular-nums">
                {items.length}
              </span>
            </h4>
            {items.map((row) => (
              <DependencyLine
                key={row.key}
                row={row}
                disabled={disabled}
                onOpen={onOpen}
              />
            ))}
          </section>
        );
      })}

      {isScanning ? (
        <section aria-hidden className="flex flex-col gap-0.5">
          <div className="flex h-7 items-center gap-1.5">
            <Skeleton className="size-4 shrink-0 rounded" />
            <Skeleton className="h-3 w-24 rounded" />
          </div>
          {["w-2/3", "w-1/2"].map((width) => (
            <div key={width} className="flex h-11 min-w-0 items-center gap-2.5">
              <Skeleton className="size-8 shrink-0 rounded-lg" />
              <div className="flex min-w-0 flex-1 flex-col">
                <div className="flex h-5 items-center">
                  <Skeleton className={cn("h-2.5 rounded", width)} />
                </div>
                <div className="flex h-4 items-center">
                  <Skeleton className="h-2 w-16 rounded" />
                </div>
              </div>
            </div>
          ))}
        </section>
      ) : (
        rows.length === 0 &&
        !error && (
          <p className="py-4 text-center text-body text-muted-foreground">
            {t("modManager.relations.none")}
          </p>
        )
      )}
    </div>
  );
}
