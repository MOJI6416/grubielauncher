import { useTranslation } from "react-i18next";
import { useAtomValue } from "jotai";
import { Link2, Loader2, Shirt } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { IUser } from "@/types/IUser";
import { Hint } from "@renderer/components/Hint";
import { navigate } from "@renderer/navigation/navigate";
import { copyWithFeedback } from "@renderer/utilities/copyFeedback";
import { buildProfileUrl } from "@/shared/siteLinks";
import { countFeature } from "@renderer/features/usage/usage";
import { ownProfileVisibilityAtom } from "./ownProfileVisibility";
import { ProfilePrivacy } from "./ProfilePrivacy";

export function ProfileActions({
  user,
  isOwner,
  isProfileHidden,
  onShowSkin,
  isSkinBusy,
  canShowSkin,
}: {
  user: IUser;
  isOwner: boolean;
  isProfileHidden: boolean;
  onShowSkin: () => void;
  isSkinBusy: boolean;
  canShowSkin: boolean;
}) {
  const { t } = useTranslation();
  const ownVisibility = useAtomValue(ownProfileVisibilityAtom);

  const isShareHidden = isOwner
    ? ownVisibility?.userId === user._id
      ? !ownVisibility.isPublic
      : user.publicProfile === false
    : isProfileHidden;
  const profileUrl = buildProfileUrl(user.nickname, user._id);
  const shareLabel = isShareHidden
    ? isOwner
      ? t("profile.shareHiddenOwn")
      : t("profile.shareHidden")
    : t("profile.share");

  const shareProfile = async () => {
    if (!profileUrl || isShareHidden) return;
    countFeature("site.profileLink");
    await copyWithFeedback(profileUrl);
  };

  return (
    <>
      {isOwner ? (
        <Button
          variant="ghost"
          size="sm"
          onClick={() => navigate({ name: "wardrobe" })}
        >
          <Shirt />
          {t("shell.nav.wardrobe")}
        </Button>
      ) : (
        <Hint content={t("skinView.title")}>
          <span className="flex">
            <Button
              variant="ghost"
              size="sm"
              disabled={isSkinBusy || !canShowSkin}
              onClick={onShowSkin}
            >
              {isSkinBusy ? <Loader2 className="animate-spin" /> : <Shirt />}
              {t("profile.actions.skin")}
            </Button>
          </span>
        </Hint>
      )}
      <Hint content={shareLabel}>
        <span className="flex">
          <Button
            variant="ghost"
            size="sm"
            disabled={!profileUrl || isShareHidden}
            onClick={() => void shareProfile()}
          >
            <Link2 />
            {t("profile.actions.share")}
          </Button>
        </span>
      </Hint>
      {isOwner && <ProfilePrivacy user={user} />}
    </>
  );
}
