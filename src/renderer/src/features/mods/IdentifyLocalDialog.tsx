import { useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  type SelectionGesture,
  applySelectionGesture,
  nextSelectionAnchor,
  preventShiftTextSelection,
  readSelectionGesture,
} from "@renderer/utilities/rangeSelection";
import { ArrowRight, CircleAlert, FileBox } from "@/components/icons";
import { ILocalIdentifyMatch, Provider } from "@/types/ModManager";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Hint } from "@renderer/components/Hint";
import { ProjectIcon } from "./ProjectIcon";
import { ContentProviderIcon } from "@renderer/components/ContentProviderIcon";

export interface IdentifyReport {
  matches: ILocalIdentifyMatch[];
  fileNames: Map<string, string>;
  total: number;
  unavailable: Provider[];
}

const PROVIDER_NAMES: Partial<Record<Provider, string>> = {
  [Provider.CURSEFORGE]: "CurseForge",
  [Provider.MODRINTH]: "Modrinth",
};

export function IdentifyLocalDialog({
  report,
  onClose,
  onLink,
}: {
  report: IdentifyReport;
  onClose: () => void;
  onLink: (matches: ILocalIdentifyMatch[]) => void;
}) {
  const { t } = useTranslation();
  const [selected, setSelected] = useState<Set<string>>(
    () => new Set(report.matches.map((match) => match.key)),
  );

  const chosen = useMemo(
    () => report.matches.filter((match) => selected.has(match.key)),
    [report.matches, selected],
  );

  const notFound = report.total - report.matches.length;
  const allSelected = selected.size === report.matches.length;
  const unavailable = report.unavailable
    .map((provider) => PROVIDER_NAMES[provider])
    .filter(Boolean)
    .join(", ");

  const anchorRef = useRef<string | null>(null);

  const toggle = (key: string, gesture: SelectionGesture) => {
    const order = report.matches.map((match) => match.key);
    const anchor = anchorRef.current;
    anchorRef.current = nextSelectionAnchor(order, anchor, key, gesture);
    setSelected((prev) =>
      applySelectionGesture(prev, order, anchor, key, gesture),
    );
  };

  return (
    <Dialog open onOpenChange={(open) => (open ? undefined : onClose())}>
      <DialogContent framed className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{t("modManager.identifyTitle")}</DialogTitle>
          <DialogDescription>{t("modManager.identifyHint")}</DialogDescription>
        </DialogHeader>

        <DialogBody className="flex max-h-[24rem] flex-col gap-2">
          <div className="flex h-7 shrink-0 items-center gap-2">
            <Button
              size="xs"
              variant="ghost"
              className="-ml-2"
              onClick={() =>
                setSelected(
                  allSelected
                    ? new Set()
                    : new Set(report.matches.map((match) => match.key)),
                )
              }
            >
              {t(
                allSelected
                  ? "modManager.clearSelection"
                  : "modManager.selectAll",
              )}
            </Button>
            <span className="ml-auto text-xs tabular-nums text-faint">
              {t("modManager.identifyFound", {
                found: report.matches.length,
                total: report.total,
              })}
            </span>
          </div>

          <div className="flex flex-col gap-1">
            {report.matches.map((match) => {
              const isSelected = selected.has(match.key);
              const fileName = report.fileNames.get(match.key) ?? "";

              return (
                <button
                  key={match.key}
                  type="button"
                  aria-pressed={isSelected}
                  onMouseDown={preventShiftTextSelection}
                  onClick={(event) =>
                    toggle(match.key, readSelectionGesture(event, true))
                  }
                  className="flex h-13 w-full min-w-0 items-center gap-3 rounded-xl bg-surface-2 px-2.5 text-left transition-colors hover:bg-surface-3 aria-pressed:bg-row-selected"
                >
                  <Checkbox
                    checked={isSelected}
                    aria-label={match.project.title}
                    className="pointer-events-none shrink-0"
                  />

                  <div className="flex size-9 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-surface-3 text-faint">
                    <ProjectIcon
                      src={match.project.iconUrl}
                      size={36}
                      fallback={<FileBox className="size-4" />}
                    />
                  </div>

                  <div className="flex min-w-0 flex-1 flex-col justify-center gap-0.5">
                    <div className="flex min-w-0 items-center gap-1.5">
                      <ContentProviderIcon
                        provider={match.provider}
                        className="size-3.5 shrink-0 text-faint"
                      />
                      <Hint
                        content={match.project.title}
                        variant="text"
                        truncatedOnly
                      >
                        <span className="truncate text-sm font-semibold text-foreground">
                          {match.project.title}
                        </span>
                      </Hint>
                      <Hint
                        content={
                          match.version.versionNumber || match.version.name
                        }
                        variant="text"
                        truncatedOnly
                      >
                        <span className="shrink-0 truncate text-xs text-faint">
                          {match.version.versionNumber || match.version.name}
                        </span>
                      </Hint>
                    </div>
                    <Hint content={fileName} variant="text" truncatedOnly>
                      <span className="flex min-w-0 items-center gap-1 text-xs text-muted-foreground">
                        <ArrowRight className="size-3.5 shrink-0 text-faint" />
                        <span className="truncate font-mono">{fileName}</span>
                      </span>
                    </Hint>
                  </div>
                </button>
              );
            })}
          </div>

          {(notFound > 0 || unavailable) && (
            <div className="flex shrink-0 flex-col gap-1 pt-1 text-body text-muted-foreground">
              {notFound > 0 && (
                <p>{t("modManager.identifyNotFound", { count: notFound })}</p>
              )}
              {unavailable && (
                <p className="flex items-center gap-1.5 text-warning">
                  <CircleAlert className="size-4 shrink-0" />
                  {t("modManager.identifyUnavailable", {
                    providers: unavailable,
                  })}
                </p>
              )}
            </div>
          )}
        </DialogBody>

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            {t("common.cancel")}
          </Button>
          <Button
            disabled={chosen.length === 0}
            onClick={() => {
              onLink(chosen);
              onClose();
            }}
          >
            {t("modManager.identifyLink", { count: chosen.length })}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
