import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  type SelectionGesture,
  applySelectionGesture,
  nextSelectionAnchor,
  preventShiftTextSelection,
  readSelectionGesture,
} from "@renderer/utilities/rangeSelection";
import { useAtomValue } from "jotai";
import { Server as ServerIcon } from "@/components/icons";
import { IServer } from "@/types/ServersList";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Hint } from "@renderer/components/Hint";
import { selectedVersionAtom, versionsAtom } from "@renderer/stores/atoms";
import { ServerFavicon } from "./ServerVisuals";
import { findDuplicateAddress, normalizeAddress } from "./serverList";
import { useRedact } from "@renderer/features/streamer/streamerMode";

const api = window.api;

interface Candidate {
  instance: string;
  server: IServer;
  key: string;
}

export function ServerImport({
  servers,
  onImport,
  onClose,
}: {
  servers: IServer[];
  onImport: (servers: IServer[]) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const redact = useRedact();
  const versions = useAtomValue(versionsAtom);
  const selectedVersion = useAtomValue(selectedVersionAtom);

  const [candidates, setCandidates] = useState<Candidate[] | null>(null);
  const [picked, setPicked] = useState<Record<string, boolean>>({});

  useEffect(() => {
    let cancelled = false;

    void (async () => {
      const others = versions
        .map((entry) => entry.version)
        .filter((entry) => entry.name !== selectedVersion?.version.name);

      const groups = others.length ? await api.servers.versions(others) : [];
      if (cancelled) return;

      const found: Candidate[] = [];
      const seen = new Set<string>();

      for (const group of groups) {
        for (const server of (group.servers ?? []) as IServer[]) {
          if (!server?.ip) continue;
          if (findDuplicateAddress(servers, server.ip) >= 0) continue;

          const key = normalizeAddress(server.ip);
          if (seen.has(key)) continue;
          seen.add(key);

          found.push({ instance: group.version, server, key });
        }
      }

      setCandidates(found);
    })();

    return () => {
      cancelled = true;
    };
  }, [versions, selectedVersion, servers]);

  const chosen = useMemo(
    () => (candidates ?? []).filter((entry) => picked[entry.key]),
    [candidates, picked],
  );

  const anchorRef = useRef<string | null>(null);

  const pick = (key: string, gesture: SelectionGesture) => {
    const order = (candidates ?? []).map((entry) => entry.key);
    const anchor = anchorRef.current;
    anchorRef.current = nextSelectionAnchor(order, anchor, key, gesture);
    setPicked((prev) => {
      const current = new Set(order.filter((entryKey) => prev[entryKey]));
      const next = applySelectionGesture(current, order, anchor, key, gesture);
      return Object.fromEntries(
        order.map((entryKey) => [entryKey, next.has(entryKey)]),
      );
    });
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        framed
        aria-describedby={undefined}
        className="max-h-[85vh] sm:w-min sm:max-w-lg sm:min-w-md"
      >
        <DialogHeader>
          <DialogTitle>{t("servers.importTitle")}</DialogTitle>
        </DialogHeader>

        <DialogBody className="-mx-2">

        {candidates === null ? (
          <div
            aria-busy
            className="flex flex-col gap-1 [&_[data-slot=skeleton]]:bg-surface-1"
          >
            {[0, 1, 2, 3].map((row) => (
              <div
                key={row}
                className="flex min-w-0 items-center gap-2.5 rounded-lg px-2 py-1.5"
              >
                <Skeleton className="size-4 shrink-0 rounded-[4px]" />
                <Skeleton className="size-7 shrink-0 rounded-lg" />
                <div className="min-w-0 flex-1">
                  <div className="flex h-5 items-center">
                    <Skeleton className="h-3 w-32 rounded" />
                  </div>
                  <div className="flex h-4 items-center">
                    <Skeleton className="h-2.5 w-24 rounded" />
                  </div>
                </div>
                <Skeleton className="h-2.5 w-16 shrink-0 rounded" />
              </div>
            ))}
          </div>
        ) : !candidates.length ? (
          <Empty className="border-0 bg-transparent py-8">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <ServerIcon />
              </EmptyMedia>
              <EmptyTitle>{t("servers.importNothing")}</EmptyTitle>
              <EmptyDescription>{t("servers.importEmpty")}</EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          <ScrollArea className="max-h-72">
            <div className="flex flex-col gap-1">
              {candidates.map((entry) => (
                <label
                  key={entry.key}
                  onMouseDown={preventShiftTextSelection}
                  onClickCapture={(event) => {
                    event.preventDefault();
                    pick(entry.key, readSelectionGesture(event, true));
                  }}
                  className="flex min-w-0 cursor-pointer items-center gap-2.5 rounded-lg px-2 py-1.5 transition-colors hover:bg-row-hover"
                >
                  <Checkbox checked={picked[entry.key] === true} />
                  <ServerFavicon icon={entry.server.icon} size={28} />
                  <span className="min-w-0 flex-1">
                    <Hint
                      content={redact.text(entry.server.name)}
                      variant="text"
                      truncatedOnly
                    >
                      <span className="block truncate text-sm">
                        {redact.text(entry.server.name)}
                      </span>
                    </Hint>
                    <Hint
                      content={redact.value(entry.server.ip)}
                      variant="text"
                      truncatedOnly
                    >
                      <span className="block truncate text-xs text-muted-foreground">
                        {redact.value(entry.server.ip)}
                      </span>
                    </Hint>
                  </span>
                  <Hint content={entry.instance} variant="text" truncatedOnly>
                    <span className="max-w-28 shrink-0 truncate text-xs text-muted-foreground">
                      {entry.instance}
                    </span>
                  </Hint>
                </label>
              ))}
            </div>
          </ScrollArea>
        )}

        </DialogBody>

        <DialogFooter className="items-center">
          {candidates?.length && !chosen.length ? (
            <p className="mr-auto text-xs text-muted-foreground">
              {t("servers.importPick")}
            </p>
          ) : null}
          <Button variant="outline" onClick={onClose}>
            {t("common.cancel")}
          </Button>
          <Button
            disabled={!chosen.length}
            onClick={() =>
              onImport(
                chosen.map((entry) => ({
                  name: entry.server.name,
                  ip: entry.server.ip,
                  icon: entry.server.icon,
                  acceptTextures: entry.server.acceptTextures ?? null,
                })),
              )
            }
          >
            {t("servers.importAction", { count: chosen.length })}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
