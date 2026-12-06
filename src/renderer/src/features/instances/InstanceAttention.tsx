import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { ChevronDown, CircleAlert, Loader2 } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { Hint } from "@renderer/components/Hint";
import { Panel } from "@renderer/components/layout/Panel";
import type { AttentionKind } from "./attentionKinds";
import { UpdateSummary, hasUpdateDetails, summaryCounts } from "./updateSummary";

export interface AttentionHandlers {
  updateSummary?: UpdateSummary;
  isUpdateDetailsOpen: boolean;
  onToggleUpdateDetails: () => void;
  isSyncing: boolean;
  canSync: boolean;
  onSync: () => void;
  isRepairing: boolean;
  canRepair: boolean;
  onRepair: () => void;
  modpackUpdate?: { from: string; to: string };
  onOpenModpack: () => void;
  loaderUpdate?: { loader: string; from?: string; to: string };
  onOpenLoader: () => void;
  modUpdates: number;
  onOpenContent: () => void;
}

function Row({
  tone,
  title,
  detail,
  detailTone,
  children,
}: {
  tone: "warning" | "destructive" | "success";
  title: string;
  detail?: string;
  detailTone?: "warning" | "muted";
  children?: ReactNode;
}) {
  return (
    <li className="flex min-h-10 min-w-0 items-center gap-3 py-1">
      <span
        aria-hidden
        className={cn(
          "size-2 shrink-0 rounded-full",
          tone === "warning"
            ? "bg-warning"
            : tone === "success"
              ? "bg-success"
              : "bg-destructive",
        )}
      />
      <span className="flex min-w-0 flex-1 flex-col">
        <Hint content={title} variant="text" truncatedOnly>
          <span className="line-clamp-2 text-body text-foreground">{title}</span>
        </Hint>
        {detail && (
          <Hint content={detail} variant="text" truncatedOnly>
            <span
              className={cn(
                "line-clamp-2 text-xs",
                detailTone === "warning" ? "text-warning" : "text-muted-foreground",
              )}
            >
              {detail}
            </span>
          </Hint>
        )}
      </span>
      {children && (
        <span className="flex shrink-0 items-center gap-1">{children}</span>
      )}
    </li>
  );
}

export function InstanceAttention({
  kinds,
  handlers,
  className,
}: {
  kinds: AttentionKind[];
  handlers: AttentionHandlers;
  className?: string;
}) {
  const { t } = useTranslation();
  const counts = handlers.updateSummary
    ? summaryCounts(handlers.updateSummary)
    : null;
  const countLine =
    counts && counts.total > 0
      ? [
          counts.added > 0
            ? t("modpackDiff.countAdded", { count: counts.added })
            : "",
          counts.updated > 0
            ? t("modpackDiff.countUpdated", { count: counts.updated })
            : "",
          counts.removed > 0
            ? t("modpackDiff.countRemoved", { count: counts.removed })
            : "",
        ]
          .filter(Boolean)
          .join(" · ")
      : undefined;

  const detailsToggle =
    handlers.updateSummary && hasUpdateDetails(handlers.updateSummary) ? (
      <Button
        type="button"
        size="sm"
        variant="ghost"
        aria-expanded={handlers.isUpdateDetailsOpen}
        onClick={handlers.onToggleUpdateDetails}
      >
        {t("versions.overview.details")}
        <ChevronDown
          className={cn(
            "transition-transform",
            handlers.isUpdateDetailsOpen && "rotate-180",
          )}
        />
      </Button>
    ) : null;

  return (
    <Panel
      title={t("versions.overview.attention")}
      icon={CircleAlert}
      className={cn("shrink-0", className)}
      bodyClassName="px-4 pb-2"
    >
      <ul className="flex flex-col">
        {kinds.map((kind) => {
          if (kind === "broken") {
            return (
              <Row
                key={kind}
                tone="destructive"
                title={t("versions.state.notInstalled")}
                detail={t("versions.repairHint")}
              >
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={!handlers.canRepair}
                  onClick={handlers.onRepair}
                >
                  {handlers.isRepairing && <Loader2 className="animate-spin" />}
                  {t("versions.repair")}
                </Button>
              </Row>
            );
          }

          if (kind === "sync") {
            return (
              <Row
                key={kind}
                tone="warning"
                title={
                  countLine
                    ? `${t("versions.hostChanged")} · ${countLine}`
                    : t("versions.hostChanged")
                }
                detail={t("versions.syncReplacesFiles")}
                detailTone="warning"
              >
                {detailsToggle}
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={!handlers.canSync}
                  onClick={handlers.onSync}
                >
                  {handlers.isSyncing && <Loader2 className="animate-spin" />}
                  {t("versions.synchronize")}
                </Button>
              </Row>
            );
          }

          if (kind === "publishedAhead") {
            return (
              <Row
                key={kind}
                tone="warning"
                title={t("versions.update.publishedAhead")}
                detail={t("versions.updateAheadHint")}
              >
                {detailsToggle}
              </Row>
            );
          }

          if (kind === "modpack" && handlers.modpackUpdate) {
            return (
              <Row
                key={kind}
                tone="warning"
                title={t("versions.overview.modpackUpdate")}
                detail={`${handlers.modpackUpdate.from} → ${handlers.modpackUpdate.to}`}
              >
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={handlers.onOpenModpack}
                >
                  {t("common.update")}
                </Button>
              </Row>
            );
          }

          if (kind === "loader" && handlers.loaderUpdate) {
            return (
              <Row
                key={kind}
                tone="warning"
                title={t("versions.overview.loaderUpdate", {
                  loader: handlers.loaderUpdate.loader,
                })}
                detail={`${handlers.loaderUpdate.from ?? "—"} → ${handlers.loaderUpdate.to}`}
              >
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={handlers.onOpenLoader}
                >
                  {t("common.update")}
                </Button>
              </Row>
            );
          }

          if (kind === "mods") {
            return (
              <Row
                key={kind}
                tone="success"
                title={t("versions.overview.modUpdates", {
                  count: handlers.modUpdates,
                })}
              >
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={handlers.onOpenContent}
                >
                  {t("versions.overview.show")}
                </Button>
              </Row>
            );
          }

          return null;
        })}
      </ul>
    </Panel>
  );
}
