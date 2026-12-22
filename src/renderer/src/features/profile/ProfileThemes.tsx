import { useAtomValue } from "jotai";
import { useTranslation } from "react-i18next";
import { Palette } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { ACCENTS, DEFAULT_ACCENT, isAccentId } from "@/shared/accents";
import type { GalleryTheme, PublishedTheme } from "@/shared/themeGallery";
import {
  GalleryCard,
  useGalleryInstall,
} from "@renderer/features/theme/GalleryCard";
import { PublicationStatus } from "@renderer/features/theme/PublicationStatus";
import { navigate } from "@renderer/navigation/navigate";
import { settingsAtom } from "@renderer/stores/atoms";
import {
  ProfileShelf,
  type ShelfSource,
  type ShelfTexts,
} from "./ProfileShelf";
import { THEME_SHELF_GRID, ThemeCardsSkeleton } from "./ProfileSkeleton";
import { useOwnThemes } from "./useProfileData";

type ShelfTheme = GalleryTheme & Partial<Pick<PublishedTheme, "status">>;

function ThemeShelf({
  items,
  source,
  ...texts
}: ShelfTexts & { items: ShelfTheme[]; source: ShelfSource }) {
  const settings = useAtomValue(settingsAtom);
  const { installing, install, stateOf } = useGalleryInstall();
  const accentId = isAccentId(settings.accent)
    ? settings.accent
    : DEFAULT_ACCENT;

  return (
    <ProfileShelf
      {...texts}
      icon={Palette}
      source={source}
      skeleton={<ThemeCardsSkeleton />}
      isEmpty={items.length === 0}
      downloads={items.reduce((sum, item) => sum + item.downloads, 0)}
    >
      <div className={THEME_SHELF_GRID}>
        {items.map((item) => (
          <GalleryCard
            key={item.id}
            item={item}
            accent={ACCENTS[accentId].primary}
            state={stateOf(item)}
            installing={installing.has(item.id)}
            showAuthor={false}
            onInstall={() => void install(item)}
            footer={
              item.status && item.status !== "approved" ? (
                <PublicationStatus status={item.status} className="h-8 px-1" />
              ) : undefined
            }
          />
        ))}
      </div>
    </ProfileShelf>
  );
}

export function ProfilePublicThemes({
  nickname,
  items,
  source,
}: {
  nickname: string;
  items: GalleryTheme[];
  source: ShelfSource;
}) {
  const { t } = useTranslation();

  return (
    <ThemeShelf
      title={t("profile.publicThemes", { nickname })}
      items={items}
      source={source}
      errorText={t("profile.publicThemesError")}
      emptyText={t("profile.publicThemesEmpty")}
    />
  );
}

export function ProfileOwnThemes() {
  const { t } = useTranslation();
  const themes = useOwnThemes();

  return (
    <ThemeShelf
      title={t("profile.ownThemes")}
      items={themes.data ?? []}
      source={{
        isLoading: themes.isPending && themes.fetchStatus !== "idle",
        isError: themes.isError,
        onRetry: () => void themes.refetch(),
      }}
      errorText={t("profile.ownShelfError")}
      emptyText={t("profile.ownThemesEmpty")}
      emptyAction={
        <Button
          variant="outline"
          size="sm"
          onClick={() => navigate({ name: "settings", section: "appearance" })}
        >
          <Palette />
          {t("settings.sections.appearance")}
        </Button>
      }
    />
  );
}
