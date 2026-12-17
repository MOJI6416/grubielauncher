export type ProfileSection = "achievements" | "leaderboard" | "modpacks" | null;

const SECTIONS: Exclude<ProfileSection, null>[] = [
  "achievements",
  "leaderboard",
  "modpacks",
];

const OWNER_ONLY: Exclude<ProfileSection, null>[] = [
  "achievements",
  "leaderboard",
];

export function parseProfileSection(value: string | undefined): ProfileSection {
  if (!value) return null;
  return SECTIONS.includes(value as Exclude<ProfileSection, null>)
    ? (value as ProfileSection)
    : null;
}

export function resolveProfileSection(
  value: ProfileSection,
  isOwner: boolean,
): ProfileSection {
  if (!value) return null;
  if (!isOwner && OWNER_ONLY.includes(value)) return null;
  return value;
}

const OWNER_TABS: ProfileSection[] = [
  null,
  "achievements",
  "leaderboard",
  "modpacks",
];

const GUEST_TABS: ProfileSection[] = [null, "modpacks"];

export const PROFILE_TAB_LABEL: Record<string, string> = {
  overview: "profile.tabs.overview",
  achievements: "profile.tabs.achievements",
  leaderboard: "profile.tabs.leaderboard",
  modpacks: "profile.tabs.modpacks",
};

export function profileTabs(isOwner: boolean): ProfileSection[] {
  return isOwner ? OWNER_TABS : GUEST_TABS;
}
