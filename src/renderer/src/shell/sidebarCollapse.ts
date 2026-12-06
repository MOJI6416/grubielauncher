import { getDefaultStore, useAtomValue } from "jotai";
import i18n from "@renderer/i18n";
import { settingsAtom } from "@renderer/stores/atoms";
import { patchSettings } from "@renderer/utilities/persistSettings";
import { showFailureToast } from "@renderer/utilities/failures";
import { layoutEditingAtom } from "@renderer/features/layout/useLayout";
import { sidebarDragAtom } from "./sidebarWidth";

export function useSidebarCollapsed(): boolean {
  const collapsed = useAtomValue(settingsAtom).sidebarCollapsed;
  const drag = useAtomValue(sidebarDragAtom);
  const editing = useAtomValue(layoutEditingAtom);
  return (drag ? drag.collapsed : collapsed) && !editing;
}

export function setSidebarCollapsed(collapsed: boolean): Promise<void> {
  if (getDefaultStore().get(settingsAtom).sidebarCollapsed === collapsed) {
    return Promise.resolve();
  }
  return patchSettings({ sidebarCollapsed: collapsed }).catch((error) => {
    showFailureToast(i18n.t("settings.saveFailed"), error, {
      channels: ["fs:writeJSON"],
    });
  });
}

export function toggleSidebar(): void {
  void setSidebarCollapsed(
    !getDefaultStore().get(settingsAtom).sidebarCollapsed,
  );
}
