import { type KeyboardEvent, type ReactNode, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useVirtualizer } from "@tanstack/react-virtual";
import { Empty, EmptyDescription } from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { Hint } from "@renderer/components/Hint";
import { formatReleaseDate, type VersionEntry } from "./versionCatalog";

const COLUMNS = 3;
const CARD_HEIGHT = 40;
const GAP = 6;
const KEY_STEP: Record<string, number> = {
  ArrowRight: 1,
  ArrowLeft: -1,
  ArrowDown: COLUMNS,
  ArrowUp: -COLUMNS,
};

export function VersionGrid({
  entries,
  value,
  onSelect,
  owned,
  language,
  label,
  isLoading,
  emptyText,
  emptyAction,
}: {
  entries: VersionEntry[];
  value?: string;
  onSelect: (entry: VersionEntry) => void;
  owned: ReadonlyMap<string, string[]>;
  language: string;
  label: string;
  isLoading: boolean;
  emptyText: string;
  emptyAction?: ReactNode;
}) {
  const { t } = useTranslation();
  const [scrollElement, setScrollElement] = useState<HTMLDivElement | null>(
    null,
  );
  const scrolledRef = useRef<string | undefined>(undefined);
  const rows = Math.ceil(entries.length / COLUMNS);

  const virtualizer = useVirtualizer({
    count: rows,
    getScrollElement: () => scrollElement,
    estimateSize: () => CARD_HEIGHT + GAP,
    overscan: 4,
  });

  const selectedIndex = entries.findIndex((entry) => entry.id === value);

  useEffect(() => {
    if (!scrollElement || !value || scrolledRef.current === value) return;
    if (selectedIndex < 0) return;

    scrolledRef.current = value;
    virtualizer.scrollToIndex(Math.floor(selectedIndex / COLUMNS), {
      align: "auto",
    });
  }, [scrollElement, selectedIndex, value, virtualizer]);

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = KEY_STEP[event.key];
    if (!step || entries.length === 0) return;

    event.preventDefault();
    const from = selectedIndex < 0 ? 0 : selectedIndex;
    const next = Math.min(entries.length - 1, Math.max(0, from + step));
    const entry = entries[next];
    scrolledRef.current = entry.id;
    onSelect(entry);
    virtualizer.scrollToIndex(Math.floor(next / COLUMNS), { align: "auto" });
    requestAnimationFrame(() =>
      scrollElement
        ?.querySelector<HTMLElement>(`[data-version-id="${CSS.escape(entry.id)}"]`)
        ?.focus(),
    );
  };

  if (entries.length === 0 && isLoading) {
    return (
      <div aria-hidden className="grid min-h-0 flex-1 grid-cols-3 content-start gap-1.5 overflow-hidden">
        {Array.from({ length: 15 }, (_, index) => (
          <Skeleton key={index} className="h-10 rounded-lg" />
        ))}
      </div>
    );
  }

  if (entries.length === 0) {
    return (
      <Empty className="surface-lit min-h-0 flex-1 gap-3 rounded-xl bg-surface-2 p-4">
        <EmptyDescription>{emptyText}</EmptyDescription>
        {emptyAction}
      </Empty>
    );
  }

  return (
    <div
      ref={setScrollElement}
      role="radiogroup"
      aria-label={label}
      onKeyDown={onKeyDown}
      className="min-h-0 flex-1 overflow-y-auto pr-1"
    >
      <div
        className="relative w-full"
        style={{ height: `${virtualizer.getTotalSize()}px` }}
      >
        {virtualizer.getVirtualItems().map((row) => (
          <div
            key={row.key}
            className="absolute top-0 left-0 grid w-full grid-cols-3 gap-1.5"
            style={{
              height: `${CARD_HEIGHT}px`,
              transform: `translateY(${row.start}px)`,
            }}
          >
            {entries
              .slice(row.index * COLUMNS, row.index * COLUMNS + COLUMNS)
              .map((entry, column) => {
                const index = row.index * COLUMNS + column;
                const isSelected = entry.id === value;
                const names = owned.get(entry.id);
                const date = formatReleaseDate(entry.releaseTime, language);

                return (
                  <button
                    key={entry.id}
                    type="button"
                    role="radio"
                    aria-checked={isSelected}
                    data-version-id={entry.id}
                    tabIndex={
                      isSelected || (selectedIndex < 0 && index === 0) ? 0 : -1
                    }
                    onClick={() => onSelect(entry)}
                    className="flex h-10 min-w-0 items-center gap-2 rounded-lg bg-surface-2 px-3 text-left transition-colors hover:bg-surface-3 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none aria-checked:bg-row-selected"
                  >
                    <span className="min-w-0 truncate text-sm font-medium text-foreground tabular-nums">
                      {entry.id}
                    </span>
                    {entry.kind !== "release" && (
                      <span
                        className={cn(
                          "shrink-0 text-xs",
                          entry.kind === "snapshot"
                            ? "text-warning"
                            : "text-muted-foreground",
                        )}
                      >
                        {t(`newInstance.versionKind.${entry.kind}`)}
                      </span>
                    )}
                    <span className="ml-auto flex shrink-0 items-center gap-2 text-xs text-faint tabular-nums">
                      {names && (
                        <Hint
                          content={t("newInstance.similar", {
                            names: names.join(", "),
                          })}
                          className="max-w-72"
                        >
                          <span className="rounded-md bg-surface-3 px-1.5 py-0.5 text-muted-foreground">
                            {t("newInstance.similarBadge")}
                          </span>
                        </Hint>
                      )}
                      {date}
                    </span>
                  </button>
                );
              })}
          </div>
        ))}
      </div>
    </div>
  );
}
