import { useLayoutEffect, useRef, useState, type RefObject } from "react";
import { useTranslation } from "react-i18next";
import { Check, ChevronDown } from "@/components/icons";
import type { InstanceTab } from "@renderer/navigation/routes";
import { cn } from "@/lib/utils";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useSlidingIndicator } from "@renderer/utilities/useSlidingIndicator";
import { SlidingIndicator } from "@renderer/components/SlidingIndicator";
import { countFeature } from "@renderer/features/usage/usage";
import { formatNumber } from "@renderer/utilities/numbers";
import { fitInstanceTabs, type InstanceTabItem } from "./instanceTabs";

const TAB =
  "relative flex h-10 shrink-0 items-center gap-1.5 rounded-md text-sm font-medium whitespace-nowrap transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none";

function AlertDot() {
  return <span aria-hidden className="size-1.5 shrink-0 rounded-full bg-warning" />;
}

function TabLabel({ item }: { item: InstanceTabItem }) {
  const { t } = useTranslation();

  return (
    <>
      <span>{t(`shell.tabs.${item.id}`)}</span>
      {item.count !== undefined && item.count > 0 && (
        <span className="text-xs font-normal text-faint tabular-nums">
          {formatNumber(item.count)}
        </span>
      )}
      {item.alert && <AlertDot />}
    </>
  );
}

function MoreLabel({ label, alert }: { label: string; alert: boolean }) {
  return (
    <>
      {label}
      <ChevronDown className="size-3.5" />
      {alert && <AlertDot />}
    </>
  );
}

function useFittingCount(
  items: InstanceTabItem[],
  active: InstanceTab | null,
  containerRef: RefObject<HTMLDivElement | null>,
  measureRef: RefObject<HTMLDivElement | null>,
) {
  const [count, setCount] = useState(items.length);
  const activeIndex = items.findIndex((item) => item.id === active);

  useLayoutEffect(() => {
    const container = containerRef.current;
    const measure = measureRef.current;
    if (!container || !measure) return;

    const update = () => {
      const widths = Array.from(
        measure.querySelectorAll<HTMLElement>("[data-measure-tab]"),
      ).map((element) => element.offsetWidth);
      const moreWidths = Array.from(
        measure.querySelectorAll<HTMLElement>("[data-measure-more]"),
      ).map((element) => element.offsetWidth);
      const style = getComputedStyle(container);
      const gap = parseFloat(style.columnGap) || 0;
      const available =
        container.clientWidth -
        (parseFloat(style.paddingLeft) || 0) -
        (parseFloat(style.paddingRight) || 0);

      setCount(
        fitInstanceTabs({
          widths,
          available,
          gap,
          moreWidth: moreWidths[0] ?? 0,
          activeIndex,
          activeMoreWidth:
            activeIndex >= 0 ? moreWidths[activeIndex + 1] : undefined,
        }),
      );
    };

    update();
    const observer = new ResizeObserver(update);
    observer.observe(container);
    observer.observe(measure);
    return () => observer.disconnect();
  }, [items, activeIndex, containerRef, measureRef]);

  return Math.min(count, items.length);
}

export function InstanceTabBar({
  items,
  active,
  onSelect,
}: {
  items: InstanceTabItem[];
  active: InstanceTab | null;
  onSelect: (tab: InstanceTab) => void;
}) {
  const { t } = useTranslation();
  const indicator = useSlidingIndicator<HTMLDivElement>();
  const measureRef = useRef<HTMLDivElement>(null);
  const count = useFittingCount(
    items,
    active,
    indicator.containerRef,
    measureRef,
  );
  const shown = items.slice(0, count);
  const more = items.slice(count);
  const activeMore = more.find((item) => item.id === active);
  const moreAlert = more.some((item) => item.alert);

  const focusables = () =>
    Array.from(
      indicator.containerRef.current?.querySelectorAll<HTMLButtonElement>(
        "[data-tab-key]",
      ) ?? [],
    );

  const focusAt = (index: number) => {
    const buttons = focusables();
    if (!buttons.length) return;
    const bounded = (index + buttons.length) % buttons.length;
    buttons[bounded].focus();
    const id = buttons[bounded].dataset.tabKey as InstanceTab | "more";
    if (id !== "more") onSelect(id);
  };

  return (
    <div className="relative min-w-0">
      <div
        ref={measureRef}
        aria-hidden
        className="pointer-events-none invisible absolute top-0 left-0 flex h-0 items-start overflow-hidden"
      >
        {items.map((item) => (
          <span key={item.id} data-measure-tab className={TAB}>
            <TabLabel item={item} />
          </span>
        ))}
        <span data-measure-more className={TAB}>
          <MoreLabel label={t("common.more")} alert={moreAlert} />
        </span>
        {items.map((item) => (
          <span key={item.id} data-measure-more className={TAB}>
            <MoreLabel label={t(`shell.tabs.${item.id}`)} alert={moreAlert} />
          </span>
        ))}
      </div>

      <div
        ref={indicator.containerRef}
        role="tablist"
        aria-label={t("versions.tabsLabel")}
        className="relative flex h-10 min-w-0 shrink-0 items-center gap-6 overflow-x-clip border-b border-border px-1"
        onKeyDown={(event) => {
          const buttons = focusables();
          const index = buttons.findIndex(
            (button) => button === document.activeElement,
          );
          if (index === -1) return;

          if (event.key === "ArrowRight") {
            event.preventDefault();
            focusAt(index + 1);
          } else if (event.key === "ArrowLeft") {
            event.preventDefault();
            focusAt(index - 1);
          } else if (event.key === "Home") {
            event.preventDefault();
            focusAt(0);
          } else if (event.key === "End") {
            event.preventDefault();
            focusAt(buttons.length - 1);
          }
        }}
      >
        {shown.map((item, index) => {
          const selected = item.id === active;
          const reachable = selected || (active === null && index === 0);

          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              id={`instance-tab-${item.id}`}
              data-tab-key={item.id}
              aria-selected={selected}
              aria-controls="instance-tabpanel"
              data-indicator-active={selected}
              tabIndex={reachable ? 0 : -1}
              onClick={() => onSelect(item.id)}
              className={cn(
                TAB,
                selected
                  ? "text-foreground"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              <TabLabel item={item} />
            </button>
          );
        })}

        {more.length > 0 && (
          <DropdownMenu
            onOpenChange={(open) => {
              if (open) countFeature("instance.moreMenu");
            }}
          >
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                role="tab"
                id={activeMore ? `instance-tab-${activeMore.id}` : undefined}
                data-tab-key="more"
                data-instance-more
                aria-selected={!!activeMore}
                aria-controls={activeMore ? "instance-tabpanel" : undefined}
                data-indicator-active={!!activeMore}
                tabIndex={activeMore ? 0 : -1}
                className={cn(
                  TAB,
                  activeMore
                    ? "text-foreground"
                    : "text-muted-foreground hover:text-foreground data-[state=open]:text-foreground",
                )}
              >
                <MoreLabel
                  label={
                    activeMore
                      ? t(`shell.tabs.${activeMore.id}`)
                      : t("common.more")
                  }
                  alert={moreAlert}
                />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="min-w-48">
              {more.map((item) => (
                <DropdownMenuItem
                  key={item.id}
                  onSelect={() => onSelect(item.id)}
                >
                  <span className="flex min-w-0 flex-1 items-center gap-1.5">
                    <TabLabel item={item} />
                  </span>
                  {item.id === active && (
                    <Check className="size-3.5 shrink-0 text-muted-foreground" />
                  )}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        )}

        <SlidingIndicator
          indicator={indicator}
          variant="underline"
          className="bg-foreground"
        />
      </div>
    </div>
  );
}
