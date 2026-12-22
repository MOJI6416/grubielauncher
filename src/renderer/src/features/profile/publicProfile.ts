import type { IModpackCard } from "@/types/Backend";
import type { IPublicProfile } from "@/types/Profile";
import type { ICatalogSkin } from "@/types/SkinManager";
import {
  normalizeGalleryTheme,
  type GalleryTheme,
} from "@/shared/themeGallery";

export function isSameProfile(
  profile: IPublicProfile | null | undefined,
  userId: string | undefined,
): boolean {
  return Boolean(profile?.id) && Boolean(userId) && profile?.id === userId;
}

export function profileModpacks(
  profile: IPublicProfile | null | undefined,
  userId: string | undefined,
): IModpackCard[] {
  if (!isSameProfile(profile, userId)) return [];

  const items = profile?.modpacks;
  return Array.isArray(items) ? items.filter((item) => Boolean(item?.id)) : [];
}

export function profileSkins(
  profile: IPublicProfile | null | undefined,
  userId: string | undefined,
): ICatalogSkin[] {
  if (!isSameProfile(profile, userId)) return [];

  const items = profile?.skins;
  return Array.isArray(items) ? items.filter((item) => Boolean(item?.id)) : [];
}

export function profileThemes(
  profile: IPublicProfile | null | undefined,
  userId: string | undefined,
): GalleryTheme[] {
  if (!isSameProfile(profile, userId)) return [];

  const items: unknown = profile?.themes;
  return Array.isArray(items)
    ? items
        .map(normalizeGalleryTheme)
        .filter((item): item is GalleryTheme => item !== null)
    : [];
}

export function knowsThemes(
  profile: IPublicProfile | null | undefined,
): boolean {
  return !profile || Array.isArray(profile.themes);
}

export function profileRank(
  profile: IPublicProfile | null | undefined,
  userId: string | undefined,
): number | null {
  if (!isSameProfile(profile, userId)) return null;

  const rank = profile?.rank;
  return typeof rank === "number" && rank > 0 ? rank : null;
}
