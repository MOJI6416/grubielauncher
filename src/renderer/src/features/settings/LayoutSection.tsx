import { useAtomValue } from "jotai";
import { useTranslation } from "react-i18next";
import {
  Blocks,
  BookUser,
  Camera,
  LayoutDashboard,
  LayoutTemplate,
  Lock,
  Newspaper,
  PanelLeftOpen,
  Play,
  Settings as LSettings,
  Shirt,
} from "@/components/icons";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  DEFAULT_INTERFACE_LAYOUT,
  DOCK_LIMITS,
  type InterfaceLayout,
  type TSettings,
} from "@/types/Settings";
import { Hint } from "@renderer/components/Hint";
import { SegmentedControl } from "@renderer/components/SegmentedControl";
import {
  DEFAULT_TAB_CHOICES,
  HIDEABLE_TABS,
  HOME_BLOCKS,
  OVERVIEW_CARDS,
  SIDEBAR_SECTIONS,
  isNavFixed,
  isSlotHidden,
  orderedNav,
  slotId,
  type NavSlot,
} from "@renderer/features/layout/layout";
import {
  dockHiddenAtom,
  resetLayout,
  resetLayoutPart,
  setSlotVisible,
  showWholeDock,
  startLayoutEditing,
  updateLayout,
  useLayout,
} from "@renderer/features/layout/useLayout";
import { SlotItem } from "@renderer/features/layout/SlotItem";
import {
  ReorderHandle,
  useNavDrag,
} from "@renderer/features/layout/ReorderHandle";
import { PresetCards } from "@renderer/features/layout/PresetCards";
import { SettingRow, SettingsGroup } from "./SettingsPrimitives";
import type { SettingsEntryId } from "./catalog";

const NAV_ICONS: Record<NavSlot, ReactNode> = {
  play: <Play className="size-4" />,
  people: <BookUser className="size-4" />,
  wardrobe: <Shirt className="size-4" />,
  screenshots: <Camera className="size-4" />,
  news: <Newspaper className="size-4" />,
  catalog: <Blocks className="size-4" />,
  settings: <LSettings className="size-4" />,
};

const NAV_LABELS: Record<NavSlot, string> = {
  play: "nav.play",
  people: "shell.nav.people",
  wardrobe: "shell.nav.wardrobe",
  screenshots: "versions.screenshots.title",
  news: "news.title",
  catalog: "shell.nav.catalog",
  settings: "settings.title",
};

function hasPrefix(
  layout: InterfaceLayout,
  prefix: string,
  except: string[] = [],
): boolean {
  return layout.hidden.some(
    (id) => id.startsWith(prefix) && !except.includes(id),
  );
}

function clearPrefix(
  layout: InterfaceLayout,
  prefix: string,
  except: string[] = [],
): InterfaceLayout {
  return {
    ...layout,
    hidden: layout.hidden.filter(
      (id) => !id.startsWith(prefix) || except.includes(id),
    ),
  };
}

function NavOrderList({ layout }: { layout: InterfaceLayout }) {
  const { t } = useTranslation();
  const order = orderedNav(layout);
  const { zone, itemProps } = useNavDrag();

  return (
    <div className="mt-2.5 flex flex-col gap-1" {...zone}>
      {order.map((slot, index) => {
        const fixed = isNavFixed(slot);
        const id = slotId.nav(slot);
        const hidden = !fixed && isSlotHidden(layout, id);
        const label = t(NAV_LABELS[slot]);

        return (
          <SlotItem
            key={slot}
            {...itemProps(slot, label)}
            className="pl-1"
            label={label}
            hidden={hidden}
            icon={NAV_ICONS[slot]}
            lead={
              <ReorderHandle
                slot={slot}
                label={label}
                index={index}
                count={order.length}
              />
            }
            onToggle={
              fixed ? undefined : () => setSlotVisible(id, label, hidden)
            }
            trail={
              fixed ? (
                <Hint content={t("layout.alwaysVisible")}>
                  <span
                    aria-label={t("layout.alwaysVisible")}
                    className="flex size-6 shrink-0 items-center justify-center text-faint"
                  >
                    <Lock className="size-3.5" />
                  </span>
                </Hint>
              ) : undefined
            }
          />
        );
      })}
    </div>
  );
}

export function LayoutSection({
  settings,
  commit,
  visible,
  query,
  isChanged,
  reset,
}: {
  settings: TSettings;
  commit: (patch: Partial<TSettings>) => void;
  visible: (id: SettingsEntryId) => boolean;
  query: string;
  isChanged: (id: SettingsEntryId) => boolean;
  reset: (id: SettingsEntryId) => void;
}) {
  const { t } = useTranslation();
  const layout = useLayout();
  const dockHidden = useAtomValue(dockHiddenAtom);
  const isHeroHidden = isSlotHidden(layout, slotId.home("hero"));
  const dockSlot = slotId.section("dock");
  const isDockHidden = isSlotHidden(layout, dockSlot);
  const dockTitle = t("shell.nav.instances");

  const slots = (ids: { id: string; label: string; disabled?: boolean }[]) => (
    <div className="mt-2.5 grid grid-cols-3 gap-1.5">
      {ids.map(({ id, label, disabled }) => {
        const hidden = isSlotHidden(layout, id);
        return (
          <SlotItem
            key={id}
            label={label}
            hidden={hidden}
            disabled={disabled}
            disabledReason={t("layout.home.needsHero")}
            onToggle={() => setSlotVisible(id, label, hidden)}
          />
        );
      })}
    </div>
  );

  return (
    <div className="flex flex-col gap-4">
      <SettingsGroup
        title={t("settings.sections.layout")}
        icon={LayoutTemplate}
      >
        {visible("layoutPresets") && (
          <SettingRow
            entry="layoutPresets"
            title={t("layout.presets.title")}
            query={query}
          >
            <PresetCards settings={settings} />
          </SettingRow>
        )}

        {visible("layoutCustomize") && (
          <SettingRow
            entry="layoutCustomize"
            title={t("layout.customize")}
            query={query}
            changed={isChanged("layoutCustomize")}
            onReset={resetLayout}
            control={
              <Button
                variant="secondary"
                size="sm"
                onClick={startLayoutEditing}
              >
                <LayoutTemplate />
                {t("layout.customizeAction")}
              </Button>
            }
          />
        )}

        {visible("sidebarCollapsed") && (
          <SettingRow
            entry="sidebarCollapsed"
            htmlFor="settings-sidebarCollapsed"
            title={t("settings.interface.sidebarCollapsed")}
            query={query}
            changed={isChanged("sidebarCollapsed")}
            onReset={() => reset("sidebarCollapsed")}
            control={
              <Switch
                id="settings-sidebarCollapsed"
                checked={settings.sidebarCollapsed}
                onCheckedChange={(value) => commit({ sidebarCollapsed: value })}
              />
            }
          />
        )}

        {visible("layoutHome") && (
          <SettingRow
            entry="layoutHome"
            title={t("layout.home.rowTitle")}
            query={query}
            changed={hasPrefix(layout, "home.")}
            onReset={() =>
              resetLayoutPart(t("layout.home.rowTitle"), (current) =>
                clearPrefix(current, "home."),
              )
            }
          >
            {slots(
              HOME_BLOCKS.map((block) => ({
                id: slotId.home(block),
                label: t(`layout.home.${block}`),
                disabled: block !== "hero" && isHeroHidden,
              })),
            )}
          </SettingRow>
        )}
      </SettingsGroup>

      <SettingsGroup title={t("layout.groups.sidebar")} icon={PanelLeftOpen}>
        {visible("layoutSidebar") && (
          <SettingRow
            entry="layoutSidebar"
            title={t("layout.sidebar.title")}
            query={query}
            changed={
              layout.navOrder.length > 0 ||
              hasPrefix(layout, "sidebar.", [dockSlot])
            }
            onReset={() =>
              resetLayoutPart(t("layout.sidebar.title"), (current) => ({
                ...clearPrefix(current, "sidebar.", [dockSlot]),
                navOrder: [],
              }))
            }
          >
            <NavOrderList layout={layout} />
            {slots(
              SIDEBAR_SECTIONS.filter((section) => section !== "dock").map(
                (section) => ({
                  id: slotId.section(section),
                  label: t(`layout.sidebar.${section}`),
                }),
              ),
            )}
          </SettingRow>
        )}

        {visible("layoutDock") && (
          <SettingRow
            entry="layoutDock"
            htmlFor="settings-layoutDock"
            title={t("layout.dock.hide")}
            query={query}
            changed={isDockHidden}
            onReset={() => setSlotVisible(dockSlot, dockTitle, true)}
            control={
              <Switch
                id="settings-layoutDock"
                checked={isDockHidden}
                onCheckedChange={(hide) =>
                  setSlotVisible(dockSlot, dockTitle, !hide)
                }
              />
            }
          />
        )}

        {visible("layoutDockLimit") && (
          <SettingRow
            entry="layoutDockLimit"
            title={t("layout.dock.title")}
            query={query}
            disabled={isDockHidden}
            changed={
              layout.dockLimit !== DEFAULT_INTERFACE_LAYOUT.dockLimit ||
              dockHidden.length > 0
            }
            onReset={() => {
              resetLayoutPart(t("layout.dock.title"), (current) => ({
                ...current,
                dockLimit: DEFAULT_INTERFACE_LAYOUT.dockLimit,
              }));
              showWholeDock();
            }}
            control={
              <SegmentedControl<string>
                ariaLabel={t("layout.dock.title")}
                disabled={isDockHidden}
                value={String(layout.dockLimit)}
                onChange={(value) =>
                  updateLayout((current) => ({
                    ...current,
                    dockLimit: Number(value),
                  }))
                }
                options={DOCK_LIMITS.map((limit) => ({
                  value: String(limit),
                  label: limit === 0 ? t("layout.dock.all") : String(limit),
                }))}
              />
            }
          >
            {dockHidden.length > 0 && !isDockHidden && (
              <div className="mt-2 flex items-center gap-2 text-xs text-muted-foreground">
                <span>
                  {t("layout.dock.hiddenCount", { count: dockHidden.length })}
                </span>
                <Button variant="ghost" size="xs" onClick={showWholeDock}>
                  {t("layout.dock.showAll")}
                </Button>
              </div>
            )}
          </SettingRow>
        )}
      </SettingsGroup>

      <SettingsGroup title={t("layout.groups.instance")} icon={LayoutDashboard}>
        {visible("layoutInstanceTab") && (
          <SettingRow
            entry="layoutInstanceTab"
            title={t("layout.instance.defaultTab")}
            query={query}
            changed={
              layout.instanceTab !== DEFAULT_INTERFACE_LAYOUT.instanceTab
            }
            onReset={() =>
              resetLayoutPart(t("layout.instance.defaultTab"), (current) => ({
                ...current,
                instanceTab: DEFAULT_INTERFACE_LAYOUT.instanceTab,
              }))
            }
            control={
              <Select
                value={layout.instanceTab}
                onValueChange={(value) =>
                  value &&
                  updateLayout((current) => ({
                    ...current,
                    instanceTab: value,
                  }))
                }
              >
                <SelectTrigger className="w-44">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {DEFAULT_TAB_CHOICES.map((tab) => (
                    <SelectItem key={tab} value={tab}>
                      {t(`shell.tabs.${tab}`)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            }
          />
        )}

        {visible("layoutTabs") && (
          <SettingRow
            entry="layoutTabs"
            title={t("layout.instance.tabs")}
            query={query}
            changed={hasPrefix(layout, "instance.tab.")}
            onReset={() =>
              resetLayoutPart(t("layout.instance.tabs"), (current) =>
                clearPrefix(current, "instance.tab."),
              )
            }
          >
            {slots(
              HIDEABLE_TABS.map((tab) => ({
                id: slotId.tab(tab),
                label: t(`shell.tabs.${tab}`),
              })),
            )}
          </SettingRow>
        )}

        {visible("layoutOverview") && (
          <SettingRow
            entry="layoutOverview"
            title={t("layout.instance.overview")}
            query={query}
            changed={hasPrefix(layout, "overview.")}
            onReset={() =>
              resetLayoutPart(t("layout.instance.overview"), (current) =>
                clearPrefix(current, "overview."),
              )
            }
          >
            {slots(
              OVERVIEW_CARDS.map((card) => ({
                id: slotId.card(card),
                label: t(`layout.overview.${card}`),
              })),
            )}
          </SettingRow>
        )}
      </SettingsGroup>
    </div>
  );
}
