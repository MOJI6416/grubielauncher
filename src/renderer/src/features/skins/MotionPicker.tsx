import {
  useCallback,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
  type RefObject,
} from "react";
import { useTranslation } from "react-i18next";
import { useAtom, useAtomValue, useSetAtom } from "jotai";
import { Dices, Hand } from "@/components/icons";
import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverAnchor,
  PopoverContent,
} from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import { Hint } from "@renderer/components/Hint";
import { SearchField } from "@renderer/components/SearchField";
import { motionKey, savedPosesAtom, type Motion } from "./motion";
import {
  MOTION_CATEGORIES,
  allMotions,
  gridKeyTarget,
  listedKey,
  luckyMotion,
  motionsOf,
  searchMotions,
  toMotion,
  type ListedMotion,
  type MotionCategory,
} from "./motionGroups";
import {
  motionCategoryAtom,
  motionShelfAtom,
  rememberMotionAtom,
  toggleFavouriteAtom,
} from "./motionShelf";
import { MotionTile } from "./MotionTile";
import { shapeToPose } from "./engine/poseShape";
import type { ThumbMotion } from "./engine/motionThumbs";
import { useMotionThumbs, type ThumbsLook } from "./useMotionThumbs";

const COLUMNS = 4;

function toThumb(listed: ListedMotion): ThumbMotion {
  const motion = toMotion(listed);

  return motion.kind === "clip"
    ? { clip: motion.clip }
    : { pose: shapeToPose(motion.shape) };
}

function MotionPicker({
  motion,
  look,
  query,
  onQueryChange,
  onChange,
  onOwnPose,
}: {
  motion: Motion;
  look: ThumbsLook;
  query: string;
  onQueryChange: (query: string) => void;
  onChange: (motion: Motion) => void;
  onOwnPose?: () => void;
}) {
  const { t } = useTranslation();
  const saved = useAtomValue(savedPosesAtom);
  const shelf = useAtomValue(motionShelfAtom);
  const [category, setCategory] = useAtom(motionCategoryAtom);
  const remember = useSetAtom(rememberMotionAtom);
  const toggleFavourite = useSetAtom(toggleFavouriteAtom);
  const thumbs = useMotionThumbs(look);
  const [recent, setRecent] = useState(shelf.recent);
  const [focusedKey, setFocusedKey] = useState<string | null>(null);
  const gridRef = useRef<HTMLDivElement | null>(null);

  const labelOf = useCallback(
    (listed: ListedMotion) => {
      switch (listed.kind) {
        case "clip":
          return t(`skinStage.animations.${listed.clip}`);
        case "preset":
          return t(`skin3d.poses.${listed.preset}`);
        default:
          return listed.pose.name;
      }
    },
    [t],
  );

  const isSearching = query.trim().length > 0;
  const listed = useMemo(
    () =>
      isSearching
        ? searchMotions(query, allMotions(saved), labelOf)
        : motionsOf(category, saved, {
            favourites: shelf.favourites,
            recent,
          }),
    [isSearching, query, saved, labelOf, category, shelf.favourites, recent],
  );

  const current = motionKey(motion);
  const keys = listed.map(listedKey);
  const reachable = Math.max(
    0,
    focusedKey !== null && keys.includes(focusedKey)
      ? keys.indexOf(focusedKey)
      : keys.indexOf(current),
  );

  const choose = (next: ListedMotion) => {
    onChange(toMotion(next));
    remember(listedKey(next));
  };

  const open = (next: MotionCategory) => {
    onQueryChange("");
    setFocusedKey(null);
    setRecent(shelf.recent);
    setCategory(next);
  };

  const surprise = () => {
    const { clip, group } = luckyMotion(
      motion.kind === "clip" ? motion.clip : null,
    );
    open(group);
    choose({ kind: "clip", clip });
  };

  const focusTile = (index: number) =>
    gridRef.current
      ?.querySelectorAll<HTMLElement>('[role="radio"]')
      .item(index)
      ?.focus();

  const walkGrid = (event: KeyboardEvent<HTMLDivElement>) => {
    if ((event.target as HTMLElement).getAttribute("role") !== "radio") return;
    const target = gridKeyTarget(event.key, reachable, listed.length, COLUMNS);
    if (target === null) return;
    event.preventDefault();
    focusTile(target);
  };

  const walkCategories = (event: KeyboardEvent<HTMLDivElement>) => {
    const target = gridKeyTarget(
      event.key,
      MOTION_CATEGORIES.indexOf(category),
      MOTION_CATEGORIES.length,
      1,
    );
    if (target === null) return;
    event.preventDefault();
    open(MOTION_CATEGORIES[target]);
    event.currentTarget
      .querySelectorAll<HTMLElement>('[role="tab"]')
      .item(target)
      ?.focus();
  };

  return (
    <>
      <div className="flex shrink-0 gap-1.5">
        <SearchField
          autoFocus
          value={query}
          onValueChange={onQueryChange}
          placeholder={t("skin3d.motion.search")}
          aria-label={t("skin3d.motion.search")}
          className="flex-1"
          onKeyDown={(event) => {
            if (event.key === "ArrowDown" && listed.length > 0) {
              event.preventDefault();
              focusTile(isSearching ? 0 : reachable);
            }
            if (event.key === "Enter" && isSearching && listed.length > 0) {
              event.preventDefault();
              choose(listed[0]);
            }
          }}
        />
        <Hint content={t("skin3d.motion.random")}>
          <Button
            size="icon-sm"
            variant="outline"
            aria-label={t("skin3d.motion.random")}
            onClick={surprise}
          >
            <Dices />
          </Button>
        </Hint>
      </div>

      <div className="flex min-h-0 flex-1 gap-2">
        <div className="flex w-32 shrink-0 flex-col">
          <div
            role="tablist"
            aria-orientation="vertical"
            aria-label={t("skin3d.motion.title")}
            className="grid gap-0.5"
            onKeyDown={walkCategories}
          >
            {MOTION_CATEGORIES.map((value) => {
              const isOpen = value === category;

              return (
                <button
                  key={value}
                  type="button"
                  role="tab"
                  id={`motion-tab-${value}`}
                  aria-controls="motion-list"
                  aria-selected={isOpen && !isSearching}
                  tabIndex={isOpen ? 0 : -1}
                  onClick={() => open(value)}
                  className={cn(
                    "h-8 truncate rounded-lg px-2 text-left text-body transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
                    isOpen && !isSearching
                      ? "bg-row-selected text-foreground"
                      : "text-muted-foreground hover:bg-float-hover hover:text-foreground",
                  )}
                >
                  {t(`skin3d.motion.${value}`)}
                </button>
              );
            })}
          </div>
          {onOwnPose ? (
            <Hint content={t("skin3d.motion.own")}>
              <Button
                size="sm"
                variant="outline"
                className="mt-auto w-full justify-start px-2"
                onClick={onOwnPose}
              >
                <Hand />
                <span className="truncate">{t("skin3d.motion.ownShort")}</span>
              </Button>
            </Hint>
          ) : null}
        </div>

        <div
          id="motion-list"
          role="tabpanel"
          aria-labelledby={`motion-tab-${category}`}
          className="min-h-0 min-w-0 flex-1 overflow-y-auto overscroll-contain"
        >
          {listed.length > 0 ? (
            <div
              ref={gridRef}
              role="radiogroup"
              aria-label={
                isSearching
                  ? t("skin3d.motion.search")
                  : t(`skin3d.motion.${category}`)
              }
              className="grid grid-cols-4 gap-1 p-0.5"
              onKeyDown={walkGrid}
            >
              {listed.map((item, index) => {
                const key = keys[index];

                return (
                  <MotionTile
                    key={key}
                    label={labelOf(item)}
                    thumb={toThumb(item)}
                    thumbs={thumbs}
                    isSelected={key === current}
                    isFavourite={shelf.favourites.includes(key)}
                    isReachable={index === reachable}
                    onSelect={() => choose(item)}
                    onFocus={() => setFocusedKey(key)}
                    onToggleFavourite={() => toggleFavourite(key)}
                  />
                );
              })}
            </div>
          ) : (
            <p className="flex h-full items-center justify-center px-6 text-center text-body text-muted-foreground">
              {t(
                isSearching
                  ? "skin3d.motion.nothing"
                  : category === "favourites"
                    ? "skin3d.motion.noFavourites"
                    : "skin3d.motion.noRecent",
              )}
            </p>
          )}
        </div>
      </div>
    </>
  );
}

export function MotionPopover({
  motion,
  look,
  onChange,
  onOwnPose,
  anchor,
  side,
  modal,
  children,
}: {
  motion: Motion;
  look: ThumbsLook;
  onChange: (motion: Motion) => void;
  onOwnPose?: () => void;
  anchor: RefObject<HTMLElement | null>;
  side: "left" | "bottom";
  modal?: boolean;
  children: ReactNode;
}) {
  const [isOpen, setOpen] = useState(false);
  const [query, setQuery] = useState("");

  const changeOpen = (next: boolean) => {
    setOpen(next);
    setQuery("");
  };

  return (
    <Popover modal={modal} open={isOpen} onOpenChange={changeOpen}>
      {children}
      <PopoverAnchor virtualRef={anchor as RefObject<HTMLElement>} />
      <PopoverContent
        side={side}
        onEscapeKeyDown={(event) => {
          if (!query) return;
          event.preventDefault();
          setQuery("");
        }}
        className="flex h-102 w-128 flex-col gap-2 overflow-hidden p-2"
      >
        <MotionPicker
          motion={motion}
          look={look}
          query={query}
          onQueryChange={setQuery}
          onChange={onChange}
          onOwnPose={
            onOwnPose &&
            (() => {
              changeOpen(false);
              onOwnPose();
            })
          }
        />
      </PopoverContent>
    </Popover>
  );
}
