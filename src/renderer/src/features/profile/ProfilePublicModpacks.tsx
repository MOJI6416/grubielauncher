import { useCallback } from "react";
import { useTranslation } from "react-i18next";
import { useAtomValue } from "jotai";
import { Boxes, HardDriveDownload, Loader2 } from "@/components/icons";
import { Button } from "@/components/ui/button";
import type { IModpack, IModpackCard } from "@/types/Backend";
import { networkAtom, settingsAtom } from "@renderer/stores/atoms";
import { navigate } from "@renderer/navigation/navigate";
import { openNewInstance } from "@renderer/features/instances/newInstance";
import { CommunityPackCard } from "@renderer/features/community/CommunityPackCard";
import {
  findInstalledInstanceKey,
  useInstalledShareCodes,
} from "@renderer/features/community/installedPacks";
import { usePackInstall } from "@renderer/features/community/usePackInstall";
import { InstallHints } from "./ProfileHints";
import { ProfileShelf, type ShelfSource } from "./ProfileShelf";
import { PackCardsSkeleton } from "./ProfileSkeleton";

export function ProfilePublicModpacks({
  nickname,
  packs,
  source,
}: {
  nickname: string;
  packs: IModpackCard[];
  source: ShelfSource;
}) {
  const { t } = useTranslation();
  const settings = useAtomValue(settingsAtom);
  const isBackendOnline = useAtomValue(networkAtom);
  const installed = useInstalledShareCodes();

  const onResolved = useCallback((modpack: IModpack) => {
    openNewInstance({ modpack, source: "community" });
  }, []);

  const { busyId, install } = usePackInstall(onResolved);

  const language = settings.lang || "en";
  const totalDownloads = packs.reduce(
    (sum, pack) => sum + (pack.downloads || 0),
    0,
  );

  return (
    <div className="flex h-full min-h-0 flex-col gap-3">
      <ProfileShelf
        icon={Boxes}
        title={t("profile.publicModpacks", { nickname })}
        source={source}
        skeleton={<PackCardsSkeleton />}
        errorText={t("profile.publicModpacksError")}
        isEmpty={packs.length === 0}
        emptyText={t("profile.publicModpacksEmpty")}
        downloads={totalDownloads}
      >
        <div className="grid content-start gap-1.5">
          {packs.map((pack) => {
            const instanceKey = findInstalledInstanceKey(installed, pack);

            return (
              <CommunityPackCard
                key={pack.id}
                pack={pack}
                language={language}
                isInstalled={Boolean(instanceKey)}
                action={
                  instanceKey ? (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() =>
                        navigate({ name: "instance", id: instanceKey })
                      }
                    >
                      {t("versions.openInstance")}
                    </Button>
                  ) : (
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={busyId !== null || !isBackendOnline}
                      onClick={() => void install(pack.id)}
                    >
                      {busyId === pack.id ? (
                        <Loader2 className="animate-spin" />
                      ) : (
                        <HardDriveDownload />
                      )}
                      {t("common.install")}
                    </Button>
                  )
                }
              />
            );
          })}
        </div>
      </ProfileShelf>

      <InstallHints />
    </div>
  );
}
