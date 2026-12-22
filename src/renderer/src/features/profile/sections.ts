import type { ProfileTab } from "@renderer/navigation/routes";

export type ProfileSection = ProfileTab | null;

const SECTIONS: ProfileTab[] = [
  "achievements",
  "leaderboard",
  "modpacks",
  "skins",
  "themes",
];

const OWNER_ONLY: ProfileTab[] = ["achievements", "leaderboard"];

export function parseProfileSection(value: string | undefined): ProfileSection {
  if (!value) return null;
  return SECTIONS.includes(value as ProfileTab) ? (value as ProfileTab) : null;
}

export function resolveProfileSection(
  value: ProfileSection,
  isOwner: boolean,
): ProfileSection {
  if (!value) return null;
  if (!isOwner && OWNER_ONLY.includes(value)) return null;
  return value;
}

const OWNER_TABS: ProfileSection[] = [null, ...SECTIONS];

const GUEST_TABS: ProfileSection[] = [
  null,
  ...SECTIONS.filter((section) => !OWNER_ONLY.includes(section)),
];

export const PROFILE_TAB_LABEL: Record<string, string> = {
  overview: "profile.tabs.overview",
  achievements: "profile.tabs.achievements",
  leaderboard: "profile.tabs.leaderboard",
  modpacks: "profile.tabs.modpacks",
  skins: "profile.tabs.skins",
  themes: "profile.tabs.themes",
};

export function profileTabs(isOwner: boolean): ProfileSection[] {
  return isOwner ? OWNER_TABS : GUEST_TABS;
}
