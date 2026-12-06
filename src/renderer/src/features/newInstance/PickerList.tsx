import { ReactNode, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useVirtualizer } from "@tanstack/react-virtual";
import { Loader2 } from "@/components/icons";
import { cn } from "@/lib/utils";
import { Hint } from "@renderer/components/Hint";
import { ListSkeleton } from "@renderer/components/ListSkeleton";
import { Empty, EmptyDescription } from "@/components/ui/empty";
import { SearchField } from "@renderer/components/SearchField";

export interface PickerItem {
  id: string;
  label: string;
  meta?: string;
  badge?: string;
  tone?: "warning" | "muted";
  metaTone?: "warning";
}

const ROW_HEIGHT = 30;

export function PickerList({
  label,
  items,
  value,
  onSelect,
  query,
  onQueryChange,
  isLoading = false,
  isDisabled = false,
  emptyText,
  emptyAction,
  filters,
  total,
}: {
  label: string;
  items: PickerItem[];
  value?: string;
  onSelect: (id: string) => void;
  query: string;
  onQueryChange: (value: string) => void;
  isLoading?: boolean;
  isDisabled?: boolean;
  emptyText: string;
  emptyAction?: ReactNode;
  filters?: ReactNode;
  total?: number;
}) {
  const { t } = useTranslation();
  const [scrollElement, setScrollElement] = useState<HTMLDivElement | null>(
    null,
  );
  const selectedRef = useRef<string | undefined>(undefined);

  const virtualizer = useVirtualizer({
    count: items.length,
    getScrollElement: () => scrollElement,
    estimateSize: () => ROW_HEIGHT,
    overscan: 10,
  });

  useEffect(() => {
    if (!scrollElement || !value || selectedRef.current === value) return;

    const index = items.findIndex((item) => item.id === value);
    if (index < 0) return;

    selectedRef.current = value;
    virtualizer.scrollToIndex(index, { align: "center" });
  }, [items, value, virtualizer, scrollElement]);

  return (
    <section
      className={cn(
        "flex min-h-0 min-w-0 flex-col overflow-hidden rounded-xl bg-surface-2",
        isDisabled && "opacity-60",
      )}
    >
      <header className="flex h-10 shrink-0 items-center gap-2 pr-2 pl-3">
        <span className="shrink-0 text-sm font-semibold text-foreground">
          {label}
        </span>
        {typeof total === "number" && total > 0 && (
          <span className="shrink-0 text-xs text-faint tabular-nums">
            {total}
          </span>
        )}
        {isLoading && (
          <Loader2 className="size-3.5 shrink-0 animate-spin text-faint" />
        )}
        <SearchField
          size="sm"
          className="ml-auto flex-1"
          value={query}
          disabled={isDisabled}
          aria-label={`${label}: ${t("common.search")}`}
          placeholder={t("common.search")}
          onValueChange={onQueryChange}
          inputClassName="rounded-md border-transparent bg-surface-3 placeholder:text-faint dark:bg-surface-3"
        />
      </header>

      {filters && (
        <div className="flex shrink-0 items-center gap-1 px-2 pb-1.5">
          {filters}
        </div>
      )}

      <div
        ref={setScrollElement}
        className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden p-1"
      >
        {items.length === 0 && isLoading ? (
          <ListSkeleton rows={10} lines={1} rowClassName="h-7.5" iconClassName="hidden" />
        ) : items.length === 0 ? (
          <Empty className="h-full gap-2 p-4">
            <EmptyDescription>{emptyText}</EmptyDescription>
            {emptyAction}
          </Empty>
        ) : (
          <div
            className="relative w-full"
            style={{ height: `${virtualizer.getTotalSize()}px` }}
          >
            {virtualizer.getVirtualItems().map((row) => {
              const item = items[row.index];
              if (!item) return null;

              const isSelected = item.id === value;

              return (
                <button
                  key={item.id}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  disabled={isDisabled}
                  onClick={() => onSelect(item.id)}
                  style={{
                    height: `${row.size}px`,
                    transform: `translateY(${row.start}px)`,
                  }}
                  className="absolute top-0 left-0 flex w-full items-center gap-2 rounded-lg px-2 text-left transition-colors hover:bg-row-hover aria-selected:bg-row-selected disabled:cursor-not-allowed"
                >
                  <Hint content={item.label} variant="text" truncatedOnly>
                    <span
                      className={cn(
                        "min-w-0 truncate font-mono text-xs",
                        isSelected
                          ? "font-medium text-foreground"
                          : "text-muted-foreground",
                      )}
                    >
                      {item.label}
                    </span>
                  </Hint>

                  {item.badge && (
                    <span
                      className={cn(
                        "shrink-0 rounded-md px-1.5 py-px text-xs",
                        item.tone === "warning"
                          ? "bg-warning/15 text-warning"
                          : "bg-surface-3 text-faint",
                      )}
                    >
                      {item.badge}
                    </span>
                  )}

                  {item.meta && (
                    <span
                      className={cn(
                        "ml-auto shrink-0 text-xs tabular-nums",
                        item.metaTone === "warning"
                          ? "text-warning"
                          : "text-faint",
                      )}
                    >
                      {item.meta}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
