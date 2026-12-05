import { getDefaultStore } from "jotai";
import { historyAtom } from "@renderer/navigation/store";
import { isSameRoute, type Route } from "@renderer/navigation/routes";
import { goBack, navigate } from "@renderer/navigation/navigate";
import type { SettingsSectionId } from "./catalog";

export function openSubView(section: SettingsSectionId, view: string): void {
  navigate({ name: "settings", section, view });
}

export function leaveSubView(section: SettingsSectionId): void {
  const target: Route = { name: "settings", section };
  const history = getDefaultStore().get(historyAtom);
  const previous = history.entries[history.index - 1]?.route;
  if (previous && isSameRoute(previous, target)) goBack();
  else navigate(target, { replace: true });
}
