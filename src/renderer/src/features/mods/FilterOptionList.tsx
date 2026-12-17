import {
  type KeyboardEvent,
  type ReactNode,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { Empty, EmptyDescription } from "@/components/ui/empty";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { Hint } from "@renderer/components/Hint";

const OPTION_WIDTHS = ["w-3/5", "w-2/5", "w-1/2", "w-2/3", "w-1/3"];

function FilterOptionsSkeleton() {
  return (
    <div aria-hidden className="mb-1">
      <div className="flex h-6 items-center px-2">
        <Skeleton className="h-2.5 w-20 rounded" />
      </div>
      {OPTION_WIDTHS.map((width) => (
        <div key={width} className="flex h-8 items-center gap-2 px-2">
          <Skeleton className="size-4 shrink-0 rounded-[4px]" />
          <Skeleton className={cn("h-2.5 rounded", width)} />
        </div>
      ))}
    </div>
  );
}

export interface FilterOption {
  key: string;
  label: string;
  keywords?: string;
  count?: number;
  checked: boolean;
  disabled?: boolean;
  onToggle: () => void;
}

export interface FilterSection {
  key: string;
  title?: ReactNode;
  divided?: boolean;
  options: FilterOption[];
}

export function filterSections(
  sections: FilterSection[],
  query: string,
): FilterSection[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return sections;

  return sections
    .map((section) => ({
      ...section,
      options: section.options.filter(
        (option) =>
          option.label.toLowerCase().includes(needle) ||
          Boolean(option.keywords?.toLowerCase().includes(needle)),
      ),
    }))
    .filter((section) => section.options.length > 0);
}

export function FilterOptionList({
  sections,
  query,
  onQueryChange,
  placeholder,
  emptyText,
  isLoading = false,
}: {
  sections: FilterSection[];
  query: string;
  onQueryChange: (query: string) => void;
  placeholder: string;
  emptyText: string;
  isLoading?: boolean;
}) {
  const listRef = useRef<HTMLDivElement>(null);
  const [highlighted, setHighlighted] = useState<string | null>(null);

  const visible = useMemo(
    () => filterSections(sections, query),
    [query, sections],
  );
  const selectable = useMemo(
    () =>
      visible.flatMap((section) =>
        section.options.filter((option) => !option.disabled),
      ),
    [visible],
  );
  const active =
    selectable.find((option) => option.key === highlighted) ??
    (query.trim() ? selectable[0] : undefined);
  const activeKey = active?.key;

  useEffect(() => {
    if (!activeKey) return;
    listRef.current
      ?.querySelector(`[data-option-key="${CSS.escape(activeKey)}"]`)
      ?.scrollIntoView({ block: "nearest" });
  }, [activeKey]);

  const move = (delta: number) => {
    if (selectable.length === 0) return;
    const index = active ? selectable.indexOf(active) : -1;
    const next =
      index === -1
        ? delta > 0
          ? 0
          : selectable.length - 1
        : (index + delta + selectable.length) % selectable.length;
    setHighlighted(selectable[next].key);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      move(event.key === "ArrowDown" ? 1 : -1);
      return;
    }

    if (event.key === "Enter" && active) {
      event.preventDefault();
      active.onToggle();
      setHighlighted(active.key);
      if (query) onQueryChange("");
    }
  };

  return (
    <>
      <div className="shrink-0 border-b border-border p-1.5">
        <Input
          value={query}
          className="h-8"
          placeholder={placeholder}
          aria-label={placeholder}
          onChange={(event) => {
            onQueryChange(event.target.value);
            setHighlighted(null);
          }}
          onKeyDown={handleKeyDown}
        />
      </div>
      <div
        ref={listRef}
        className="min-h-0 flex-1 overflow-y-auto p-1.5"
      >
        {isLoading ? (
          <FilterOptionsSkeleton />
        ) : visible.length === 0 ? (
          <Empty className="gap-2 px-2 py-6">
            <EmptyDescription className="text-xs">{emptyText}</EmptyDescription>
          </Empty>
        ) : (
          visible.map((section) => (
            <div
              key={section.key}
              className={cn(
                section.divided && "mt-1 border-t border-border pt-1",
                section.title && !section.divided && "mb-1",
              )}
            >
              {section.title && (
                <p className="flex items-center gap-1.5 px-2 py-1 text-xs font-medium text-muted-foreground">
                  {section.title}
                </p>
              )}
              {section.options.map((option) => (
                <button
                  key={option.key}
                  type="button"
                  data-option-key={option.key}
                  data-highlighted={option.key === activeKey || undefined}
                  disabled={option.disabled}
                  onClick={() => {
                    option.onToggle();
                    setHighlighted(option.key);
                  }}
                  onPointerMove={() => setHighlighted(option.key)}
                  className="flex h-8 w-full items-center gap-2 rounded-lg px-2 text-left text-body transition-colors disabled:opacity-40 data-[highlighted]:bg-row-hover"
                >
                  <Checkbox
                    checked={option.checked}
                    className="pointer-events-none"
                  />
                  <Hint content={option.label} variant="text" truncatedOnly>
                    <span className="min-w-0 flex-1 truncate">
                      {option.label}
                    </span>
                  </Hint>
                  {option.count !== undefined && (
                    <span className="shrink-0 text-xs tabular-nums text-faint">
                      {option.count}
                    </span>
                  )}
                </button>
              ))}
            </div>
          ))
        )}
      </div>
    </>
  );
}
