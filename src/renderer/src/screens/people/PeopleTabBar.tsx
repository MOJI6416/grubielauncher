import { cn } from "@/lib/utils";
import type { PeopleSection } from "@renderer/navigation/routes";
import { SlidingIndicator } from "@renderer/components/SlidingIndicator";
import { useSlidingIndicator } from "@renderer/utilities/useSlidingIndicator";
import { formatBadge } from "@renderer/features/friends/peopleHub";

export function PeopleTabBar({
  tabs,
  active,
  label,
  onSelect,
}: {
  tabs: Array<{ id: PeopleSection; label: string; count?: number }>;
  active: PeopleSection;
  label: string;
  onSelect: (section: PeopleSection) => void;
}) {
  const indicator = useSlidingIndicator<HTMLDivElement>();

  return (
    <div
      ref={indicator.containerRef}
      role="tablist"
      aria-label={label}
      className="relative flex h-10 shrink-0 items-center gap-6 border-b border-border"
      onKeyDown={(event) => {
        const step =
          event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
        if (!step) return;
        event.preventDefault();
        const from = tabs.findIndex((tab) => tab.id === active);
        const index = (from + step + tabs.length) % tabs.length;
        onSelect(tabs[index].id);
        event.currentTarget
          .querySelectorAll<HTMLElement>('[role="tab"]')
          .item(index)
          ?.focus();
      }}
    >
      {tabs.map((tab) => {
        const selected = tab.id === active;

        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={selected}
            data-indicator-active={selected}
            tabIndex={selected ? 0 : -1}
            onClick={() => onSelect(tab.id)}
            className={cn(
              "relative flex h-10 shrink-0 items-center gap-1.5 text-sm font-medium whitespace-nowrap transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
              selected
                ? "text-foreground"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            {tab.label}
            {tab.count ? (
              <span className="rounded-full bg-info/15 px-1.5 text-xs font-normal text-info tabular-nums">
                {formatBadge(tab.count)}
              </span>
            ) : null}
          </button>
        );
      })}
      <SlidingIndicator indicator={indicator} variant="underline" />
    </div>
  );
}
