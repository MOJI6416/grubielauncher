import { ReactNode, useEffect, useMemo } from "react";
import { useTranslation } from "react-i18next";
import { useAtom, useAtomValue } from "jotai";
import {
  Blocks,
  BookUser,
  EyeOff,
  Gamepad2,
  LayoutTemplate,
  Lock,
  Camera,
  Newspaper,
  Play,
  Settings as LSettings,
  Shirt,
} from "@/components/icons";
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuTrigger,
} from "@/components/ui/context-menu";
import {
  accountAtom,
  friendRequestsAtom,
  friendsAtom,
  groupInvitesAtom,
  groupUnreadsAtom,
  internetAtom,
  isFriendsConnectedAtom,
  isShareModalOpenAtom,
  mutedGroupsAtom,
  networkAtom,
  versionsLoadedAtom,
} from "@renderer/stores/atoms";
import { AccountSwitcher } from "@renderer/features/accounts/AccountSwitcher";
import { friendUnreadAtom } from "@renderer/features/friends/unreadStore";
import {
  formatBadge,
  peopleBadgeCount,
} from "@renderer/features/friends/peopleHub";
import { groupMentionsAtom } from "@renderer/features/friends/groupUnreads";
import { Hint } from "@renderer/components/Hint";
import { preload, schedulePreload } from "@renderer/utilities/lazyPreload";
import { canUseBackendFeature } from "@renderer/utilities/connectivity";
import { currentRouteAtom } from "@renderer/navigation/store";
import { navigate } from "@renderer/navigation/navigate";
import { openPlayTogether } from "@renderer/features/share/togetherRoute";
import { routeBlockReason, routeBlockedKey } from "@renderer/navigation/access";
import { Route } from "@renderer/navigation/routes";
import type { RunGameParams } from "@renderer/features/launch/types";
import {
  LazyAgentScreen,
  LazyCatalogScreen,
  LazyInstanceScreen,
  LazyNewsScreen,
  LazyPeopleScreen,
  LazyScreenshotsScreen,
  LazySettingsScreen,
  LazyWardrobeScreen,
} from "@renderer/screens/lazyScreens";
import { preloadProfileScreen } from "@renderer/screens/profile/ProfileScreen";
import { InstanceDock } from "./InstanceDock";
import { NowBlock } from "./NowBlock";
import { VoicePanel } from "./VoicePanel";
import { useSlidingIndicator } from "@renderer/utilities/useSlidingIndicator";
import { SlidingIndicator } from "@renderer/components/SlidingIndicator";
import { SeasonalSidebarCorner } from "@renderer/features/seasonal/SeasonalDecor";
import { cn } from "@/lib/utils";
import { useSidebarCollapsed } from "./sidebarCollapse";
import { SidebarResizeHandle } from "./SidebarResizeHandle";
import {
  SIDEBAR_WIDTH,
  sidebarDragAtom,
  sidebarWidthAtom,
} from "./sidebarWidth";
import { useZoneStyle } from "@renderer/features/theme/zoneStyle";
import { countFeature } from "@renderer/features/usage/usage";
import {
  isNavFixed,
  isSlotHidden,
  orderedNav,
  slotId,
  visibleNav,
  type NavSlot,
} from "@renderer/features/layout/layout";
import {
  setSlotVisible,
  startLayoutEditing,
  useLayout,
  useLayoutEditing,
} from "@renderer/features/layout/useLayout";
import { SlotToggle } from "@renderer/features/layout/SlotToggle";
import {
  ReorderHandle,
  useNavDrag,
  type NavDragProps,
} from "@renderer/features/layout/ReorderHandle";

const NAV_CLASS =
  "relative flex h-9 w-full items-center gap-3 rounded-lg px-3 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground not-aria-[current=page]:hover:bg-row-hover aria-[current=page]:text-foreground aria-disabled:cursor-not-allowed aria-disabled:opacity-50 disabled:cursor-not-allowed disabled:opacity-50";

type NavConfig = {
  icon: ReactNode;
  label: string;
  current: boolean;
  disabled?: boolean;
  hint?: string;
  badge?: ReactNode;
  badgeNote?: string;
  badgeDot?: "info" | "success";
  onSelect: () => void;
  onPreload?: () => void;
};

function NavRow({
  slot,
  config,
  index,
  count,
  dragProps,
}: {
  slot: NavSlot;
  config: NavConfig;
  index: number;
  count: number;
  dragProps: (slot: NavSlot, label: string) => NavDragProps;
}) {
  const { t } = useTranslation();
  const collapsed = useSidebarCollapsed();
  const editing = useLayoutEditing();
  const layout = useLayout();
  const fixed = isNavFixed(slot);
  const hidden = !fixed && isSlotHidden(layout, slotId.nav(slot));
  const {
    icon,
    label,
    current,
    disabled,
    hint,
    badge,
    badgeNote,
    badgeDot,
    onSelect,
    onPreload,
  } = config;
  const tooltip = collapsed
    ? disabled && hint
      ? `${label} · ${hint}`
      : badgeNote
        ? `${label} · ${badgeNote}`
        : label
    : disabled
      ? hint
      : undefined;

  if (editing) {
    return (
      <div
        className={cn(NAV_CLASS, "gap-2 pr-1 pl-0.5", hidden && "opacity-45")}
        {...dragProps(slot, label)}
      >
        <ReorderHandle slot={slot} label={label} index={index} count={count} />
        <span className="relative shrink-0 text-muted-foreground">{icon}</span>
        <Hint content={label} variant="text" side="right" truncatedOnly>
          <span className="min-w-0 flex-1 truncate text-left">{label}</span>
        </Hint>
        {fixed ? (
          <Hint content={t("layout.alwaysVisible")} side="right">
            <span className="flex size-6 shrink-0 items-center justify-center text-faint">
              <Lock className="size-3" />
            </span>
          </Hint>
        ) : (
          <SlotToggle
            hidden={hidden}
            label={label}
            onToggle={() => setSlotVisible(slotId.nav(slot), label, hidden)}
          />
        )}
      </div>
    );
  }

  const hide = () => setSlotVisible(slotId.nav(slot), label, false);

  const row = (
    <button
      type="button"
      aria-current={current ? "page" : undefined}
      aria-disabled={disabled}
      data-nav-row
      data-indicator-active={current}
      onMouseEnter={onPreload}
      onFocus={onPreload}
      onClick={() => {
        if (disabled) return;
        onSelect();
      }}
      aria-label={collapsed ? label : undefined}
      className={cn(NAV_CLASS, collapsed && "justify-center px-0")}
    >
      <span className="relative shrink-0">
        {icon}
        {collapsed && badge && (
          <span
            className={cn(
              "absolute -top-0.5 -right-0.5 size-1.5 rounded-full",
              badgeDot === "info" ? "bg-info" : "bg-success",
            )}
          />
        )}
      </span>
      {!collapsed && (
        <span className="min-w-0 flex-1 truncate text-left">{label}</span>
      )}
      {!collapsed && badge}
    </button>
  );

  return (
    <ContextMenu>
      <Hint
        content={tooltip ?? label}
        side="right"
        truncatedOnly={tooltip === undefined}
      >
        <ContextMenuTrigger asChild>{row}</ContextMenuTrigger>
      </Hint>
      <ContextMenuContent className="min-w-56">
        {!fixed && (
          <ContextMenuItem onSelect={hide}>
            <EyeOff />
            <span>{t("layout.hideFromSidebar")}</span>
          </ContextMenuItem>
        )}
        <ContextMenuItem onSelect={startLayoutEditing}>
          <LayoutTemplate />
          <span>{t("layout.customize")}</span>
        </ContextMenuItem>
      </ContextMenuContent>
    </ContextMenu>
  );
}

function isRoute(route: Route, name: Route["name"]): boolean {
  return route.name === name;
}

export function Sidebar({
  runGame,
}: {
  runGame: (params: RunGameParams) => Promise<void>;
}) {
  const selectedAccount = useAtomValue(accountAtom);
  const isInternetOnline = useAtomValue(internetAtom);
  const isBackendOnline = useAtomValue(networkAtom);
  const friends = useAtomValue(friendsAtom);
  const friendUnread = useAtomValue(friendUnreadAtom);
  const friendRequests = useAtomValue(friendRequestsAtom);
  const groupInvites = useAtomValue(groupInvitesAtom);
  const groupUnreads = useAtomValue(groupUnreadsAtom);
  const mutedGroups = useAtomValue(mutedGroupsAtom);
  const groupMentions = useAtomValue(groupMentionsAtom);
  const [isShareOpen, setIsShareOpen] = useAtom(isShareModalOpenAtom);
  const isFriendsConnected = useAtomValue(isFriendsConnectedAtom);
  const route = useAtomValue(currentRouteAtom);
  const versionsLoaded = useAtomValue(versionsLoadedAtom);
  const zoneStyle = useZoneStyle("sidebar");
  const { t } = useTranslation();
  const navIndicator = useSlidingIndicator<HTMLDivElement>();
  const collapsed = useSidebarCollapsed();
  const sidebarWidth = useAtomValue(sidebarWidthAtom);
  const sidebarDrag = useAtomValue(sidebarDragAtom);
  const layout = useLayout();
  const editing = useLayoutEditing();
  const isNowVisible = !isSlotHidden(layout, slotId.section("now"));
  const isDockVisible = !isSlotHidden(layout, slotId.section("dock"));
  const navSlots = editing ? orderedNav(layout) : visibleNav(layout);
  const navDrag = useNavDrag();

  const connectivity = useMemo(
    () => ({ isInternetOnline, isBackendOnline }),
    [isBackendOnline, isInternetOnline],
  );
  const canUseBackend = canUseBackendFeature(connectivity);
  const peopleBlocked = routeBlockReason(
    { name: "people" },
    { accountType: selectedAccount?.type ?? null },
  );
  const isFriendsDisabled = peopleBlocked !== null;
  const wardrobeBlocked = routeBlockReason(
    { name: "wardrobe" },
    { accountType: selectedAccount?.type ?? null },
  );
  const friendsHint = peopleBlocked
    ? t(routeBlockedKey(peopleBlocked))
    : !canUseBackend
      ? t("app.backendUnavailable")
      : isFriendsConnected
        ? undefined
        : t("friends.unavailableHint");

  const playingFriends = useMemo(
    () =>
      friends.filter((friend) => friend.isOnline && Boolean(friend.versionName))
        .length,
    [friends],
  );

  const peopleNews = useMemo(
    () =>
      peopleBadgeCount({
        unread: friendUnread,
        groupUnreads,
        mutedGroups,
        groupMentions,
        incomingRequests: friendRequests.filter(
          (request) => request.type === "recipient",
        ).length,
        groupInvites: groupInvites.length,
      }),
    [
      friendRequests,
      friendUnread,
      groupInvites,
      groupMentions,
      groupUnreads,
      mutedGroups,
    ],
  );

  const peopleNotes = [
    peopleNews > 0
      ? t("shell.nav.peopleNews", { value: formatBadge(peopleNews) })
      : "",
    playingFriends > 0
      ? t("shell.nav.peoplePlaying", { value: playingFriends })
      : "",
  ].filter(Boolean);

  const navConfigs: Record<NavSlot, NavConfig> = {
    play: {
      icon: <Play className="size-4.5" />,
      label: t("nav.play"),
      current: isRoute(route, "home"),
      onSelect: () => navigate({ name: "home" }),
    },
    people: {
      icon: <BookUser className="size-4.5" />,
      label: t("shell.nav.people"),
      current: isRoute(route, "people"),
      disabled: isFriendsDisabled,
      hint: friendsHint,
      badge:
        peopleNews > 0 || playingFriends > 0 ? (
          <span className="flex shrink-0 items-center gap-1">
            {playingFriends > 0 && (
              <Hint
                content={t("shell.nav.peoplePlaying", {
                  value: playingFriends,
                })}
                side="right"
              >
                <span className="flex items-center gap-1 text-xs tabular-nums text-success">
                  <Gamepad2 className="size-3.5" />
                  {playingFriends}
                </span>
              </Hint>
            )}
            {peopleNews > 0 && (
              <Hint
                content={t("shell.nav.peopleNews", {
                  value: formatBadge(peopleNews),
                })}
                side="right"
              >
                <span className="flex h-4.5 min-w-4.5 items-center justify-center rounded-full bg-info/15 px-1 text-2xs leading-none tabular-nums text-info">
                  {formatBadge(peopleNews)}
                </span>
              </Hint>
            )}
          </span>
        ) : undefined,
      badgeNote: peopleNotes.length > 0 ? peopleNotes.join(" · ") : undefined,
      badgeDot: peopleNews > 0 ? "info" : "success",
      onPreload: () => preload(LazyPeopleScreen.preload),
      onSelect: () => navigate({ name: "people" }),
    },
    wardrobe: {
      icon: <Shirt className="size-4.5" />,
      label: t("shell.nav.wardrobe"),
      current: isRoute(route, "wardrobe"),
      disabled: wardrobeBlocked !== null,
      hint: wardrobeBlocked ? t(routeBlockedKey(wardrobeBlocked)) : undefined,
      onPreload: () => preload(LazyWardrobeScreen.preload),
      onSelect: () => navigate({ name: "wardrobe" }),
    },
    screenshots: {
      icon: <Camera className="size-4.5" />,
      label: t("versions.screenshots.title"),
      current: isRoute(route, "screenshots"),
      onPreload: () => preload(LazyScreenshotsScreen.preload),
      onSelect: () => navigate({ name: "screenshots" }),
    },
    news: {
      icon: <Newspaper className="size-4.5" />,
      label: t("news.title"),
      current: isRoute(route, "news"),
      onPreload: () => preload(LazyNewsScreen.preload),
      onSelect: () => navigate({ name: "news" }),
    },
    catalog: {
      icon: <Blocks className="size-4.5" />,
      label: t("shell.nav.catalog"),
      current: isRoute(route, "catalog"),
      onPreload: () => preload(LazyCatalogScreen.preload),
      onSelect: () => {
        countFeature("sidebar.catalog");
        navigate({ name: "catalog" });
      },
    },
    settings: {
      icon: <LSettings className="size-4.5" />,
      label: t("settings.title"),
      current: isRoute(route, "settings"),
      onPreload: () => preload(LazySettingsScreen.preload),
      onSelect: () => navigate({ name: "settings" }),
    },
  };

  useEffect(() => {
    if (!versionsLoaded) return;
    return schedulePreload(
      [
        LazySettingsScreen.preload,
        LazyInstanceScreen.preload,
        LazyAgentScreen.preload,
        LazyCatalogScreen.preload,
        LazyScreenshotsScreen.preload,
        preloadProfileScreen,
        LazyWardrobeScreen.preload,
      ],
      2500,
    );
  }, [versionsLoaded]);

  useEffect(() => {
    if (!isShareOpen) return;
    setIsShareOpen(false);
    openPlayTogether();
  }, [isShareOpen, setIsShareOpen]);

  return (
    <>
      <aside
        className="relative isolate flex shrink-0 flex-col bg-sidebar text-foreground"
        style={{
          ...zoneStyle,
          width: collapsed
            ? SIDEBAR_WIDTH.collapsed
            : (sidebarDrag?.width ?? sidebarWidth),
        }}
      >
        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-3 pt-2 pb-3 [scrollbar-width:none]">
          <div
            ref={navIndicator.containerRef}
            className="relative flex shrink-0 flex-col gap-0.5"
            {...navDrag.zone}
          >
            <SlidingIndicator
              indicator={navIndicator}
              variant="fill"
              className="rounded-lg bg-row-selected"
            />
            {navSlots.map((slot, index) => (
              <NavRow
                key={slot}
                slot={slot}
                config={navConfigs[slot]}
                index={index}
                count={navSlots.length}
                dragProps={navDrag.itemProps}
              />
            ))}
          </div>

          {(editing || isDockVisible) && <InstanceDock runGame={runGame} />}

          {(editing || isNowVisible) && <NowBlock />}
        </div>
        <SeasonalSidebarCorner />

        <div className="flex shrink-0 flex-col gap-2 px-3 pb-3">
          <VoicePanel />
          <AccountSwitcher collapsed={collapsed} />
        </div>
        <SidebarResizeHandle />
      </aside>
    </>
  );
}
