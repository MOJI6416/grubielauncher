import { Suspense, useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useAtomValue } from "jotai";
import { useTranslation } from "react-i18next";
import { RefreshCw, UserRound } from "@/components/icons";
import { Button } from "@/components/ui/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { authDataAtom } from "@renderer/stores/atoms";
import { goBack, navigate } from "@renderer/navigation/navigate";
import {
  parseProfileSection,
  type ProfileSection,
} from "@renderer/features/profile/sections";
import { ProfileSkeleton } from "@renderer/features/profile/ProfileSkeleton";
import {
  OWN_PROFILE_ID,
  isProfileUnavailableError,
  loadProfileUser,
} from "@renderer/features/profile/loadProfileUser";
import { lazyWithPreload } from "@renderer/utilities/lazyPreload";
import { PageHeader } from "@renderer/components/layout/PageHeader";

const loadAccountInfo = () =>
  import("@renderer/components/Account/AccountInfo");

const LazyAccountInfo = lazyWithPreload(loadAccountInfo);

export const preloadProfileScreen = LazyAccountInfo.preload;

function ProfileHeader({ isOwn }: { isOwn: boolean }) {
  const { t } = useTranslation();

  return (
    <PageHeader
      title={t("shell.nav.profile")}
      onBack={isOwn ? undefined : () => goBack()}
    />
  );
}

function openProfileSection(userId: string, next: ProfileSection) {
  navigate(
    next ? { name: "profile", userId, tab: next } : { name: "profile", userId },
    next ? {} : { replace: true },
  );
}

function ProfilePlaceholder({
  isOwn,
  userId,
  tab,
}: {
  isOwn: boolean;
  userId: string;
  tab?: string;
}) {
  return (
    <ProfileSkeleton
      isOwner={isOwn}
      section={parseProfileSection(tab)}
      onBack={isOwn ? undefined : () => goBack()}
      onSectionChange={(next) => openProfileSection(userId, next)}
    />
  );
}

export function ProfileScreen({
  userId,
  tab,
}: {
  userId: string;
  tab?: string;
}) {
  const authData = useAtomValue(authDataAtom);
  const { t } = useTranslation();
  const queryClient = useQueryClient();

  const viewerId = authData?.sub ?? null;
  const profileKey = ["profile", userId, viewerId];
  const isLegacySkinsTab = tab === "skins";

  useEffect(() => {
    if (isLegacySkinsTab) navigate({ name: "wardrobe" }, { replace: true });
  }, [isLegacySkinsTab]);

  const profile = useQuery({
    queryKey: profileKey,
    queryFn: () => loadProfileUser(userId),
  });

  const isOwn = userId === OWN_PROFILE_ID || viewerId === userId;

  const placeholder = (
    <ProfilePlaceholder isOwn={isOwn} userId={userId} tab={tab} />
  );

  if (profile.isPending) return placeholder;

  if (profile.isError || !profile.data) {
    const unavailable = isProfileUnavailableError(profile.error);

    return (
      <div className="flex h-full min-h-0 flex-col gap-3">
        <ProfileHeader isOwn={isOwn} />
        <Empty className="surface-lit min-h-0 flex-1 rounded-xl bg-surface-2">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <UserRound />
            </EmptyMedia>
            <EmptyTitle>
              {unavailable
                ? t("accountInfo.unavailable")
                : t("accountInfo.error")}
            </EmptyTitle>
            <EmptyDescription>
              {t("accountInfo.unavailableHint")}
            </EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button
              variant="outline"
              size="sm"
              onClick={() => void profile.refetch()}
            >
              <RefreshCw />
              {t("common.retry")}
            </Button>
          </EmptyContent>
        </Empty>
      </div>
    );
  }

  return (
    <Suspense fallback={placeholder}>
      <LazyAccountInfo
        key={`${userId}:${viewerId ?? ""}`}
        user={profile.data}
        isOwner={isOwn}
        section={parseProfileSection(tab)}
        onUserSynced={(next) => {
          queryClient.setQueryData(profileKey, next);
          void queryClient.invalidateQueries({
            queryKey: ["profile", "global-leaderboard"],
          });
          void queryClient.invalidateQueries({
            queryKey: ["profile", "own-rank"],
          });
        }}
        onSectionChange={(next) => openProfileSection(userId, next)}
      />
    </Suspense>
  );
}
