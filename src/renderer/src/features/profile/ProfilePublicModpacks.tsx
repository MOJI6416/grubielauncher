import { useCallback } from "react";
import { useTranslation } from "react-i18next";
import { useAtomValue } from "jotai";
import {
  AlertTriangle,
  Boxes,
  EyeOff,
  HardDriveDownload,
  Loader2,
} from "@/components/icons";
import { Button } from "@/components/ui/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
} from "@/components/ui/empty";
import { Panel } from "@renderer/components/layout/Panel";
import { formatNumber } from "@renderer/utilities/numbers";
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
import { PackCardsSkeleton } from "./ProfileSkeleton";

export function ProfilePublicModpacks({
  nickname,
  packs,
  isLoading,
  isError,
  isHidden,
  onRetry,
}: {
  nickname: string;
  packs: IModpackCard[];
  isLoading: boolean;
  isError: boolean;
  isHidden?: boolean;
  onRetry?: () => void;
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
      <Panel
        icon={Boxes}
        title={t("profile.publicModpacks", { nickname })}
        className="flex-1"
        bodyClassName="flex min-h-0 flex-col px-4 pb-4"
        action={
          <span className="text-xs whitespace-nowrap text-muted-foreground tabular-nums">
            {t("ownModpacks.totalDownloads", {
              value: isError || isHidden ? "—" : formatNumber(totalDownloads),
            })}
          </span>
        }
      >
        <div className="-mr-1 min-h-0 flex-1 overflow-y-auto pr-1">
          {isLoading ? (
            <PackCardsSkeleton />
          ) : isHidden ? (
            <PacksEmpty icon={EyeOff} text={t("profile.publicProfileHidden")} />
          ) : !isBackendOnline || isError ? (
            <PacksEmpty
              icon={AlertTriangle}
              text={
                isBackendOnline
                  ? t("profile.publicModpacksError")
                  : t("app.backendUnavailable")
              }
              action={
                isBackendOnline && onRetry ? (
                  <Button variant="outline" size="sm" onClick={onRetry}>
                    {t("common.retry")}
                  </Button>
                ) : undefined
              }
            />
          ) : packs.length === 0 ? (
            <PacksEmpty icon={Boxes} text={t("profile.publicModpacksEmpty")} />
          ) : (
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
          )}
        </div>
      </Panel>

      <InstallHints />
    </div>
  );
}

function PacksEmpty({
  icon: Icon,
  text,
  action,
}: {
  icon: typeof Boxes;
  text: string;
  action?: React.ReactNode;
}) {
  return (
    <Empty className="h-44 flex-none px-8">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <Icon />
        </EmptyMedia>
        <EmptyDescription>{text}</EmptyDescription>
      </EmptyHeader>
      {action && <EmptyContent>{action}</EmptyContent>}
    </Empty>
  );
}
