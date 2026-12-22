import { useCallback, useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useAtom, useAtomValue } from "jotai";
import { toast } from "@renderer/utilities/toast";
import { Loader2, RefreshCw, ShieldAlert } from "@/components/icons";
import { ICatalogSkin } from "@/types/SkinManager";
import { Button } from "@/components/ui/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@/components/ui/empty";
import {
  internetAtom,
  networkAtom,
  pendingSkinDeepLinkAtom,
} from "@renderer/stores/atoms";
import { canOpenSkinManagerForAccount } from "@renderer/utilities/connectivity";
import { showFailureToast } from "@renderer/utilities/failures";
import { CatalogPanel } from "@renderer/features/skins/CatalogPanel";
import { WardrobePanel } from "@renderer/features/skins/WardrobePanel";
import { useSkinsData } from "@renderer/features/skins/useSkinsData";
import {
  WardrobeBodySkeleton,
  WardrobeHeader,
  type WardrobeMode,
} from "@renderer/features/skins/WardrobeSkeleton";
import { ignoreFailure } from "@renderer/utilities/ignoreFailure";
import { countFeature } from "@renderer/features/usage/usage";
import { GrubieMedia } from "@renderer/features/grubie/GrubieMedia";

const api = window.api;

export type ManageSkinsMode = WardrobeMode;

export function ManageSkins({
  mode,
  onModeChange,
}: {
  mode: ManageSkinsMode;
  onModeChange: (
    mode: ManageSkinsMode,
    options?: { replace?: boolean; byPlayer?: boolean },
  ) => void;
}) {
  const { t } = useTranslation();
  const isInternetOnline = useAtomValue(internetAtom);
  const isBackendOnline = useAtomValue(networkAtom);
  const [pendingSkinDeepLink, setPendingSkinDeepLink] = useAtom(
    pendingSkinDeepLinkAtom,
  );

  const { data, setData, status, reload, account, authData, backendToken } =
    useSkinsData();

  const [deepLinkSkinId, setDeepLinkSkinId] = useState<string | null>(null);
  const [isImporting, setIsImporting] = useState(false);
  const [isRetrying, setIsRetrying] = useState(false);

  const handleRetry = useCallback(async () => {
    setIsRetrying(true);
    try {
      if (!(await reload())) {
        showFailureToast(t("manageSkins.loadErrorTitle"), null, {
          channels: ["skins:load"],
        });
      }
    } finally {
      setIsRetrying(false);
    }
  }, [reload, t]);

  useEffect(() => {
    if (!pendingSkinDeepLink) return;

    setDeepLinkSkinId(pendingSkinDeepLink);
    if (mode !== "catalog") onModeChange("catalog", { replace: true });
    setPendingSkinDeepLink(null);
  }, [pendingSkinDeepLink, setPendingSkinDeepLink, mode, onModeChange]);

  const canUseSkinService = useMemo(
    () =>
      account?.type !== "elyby" &&
      account?.type !== "littleskin" &&
      account?.type !== "yggdrasil" &&
      canOpenSkinManagerForAccount(account?.type, {
        isInternetOnline,
        isBackendOnline,
      }),
    [account?.type, isBackendOnline, isInternetOnline],
  );

  const handleImportFromCatalog = useCallback(
    async (skin: ICatalogSkin) => {
      if (!authData || !account) return;
      countFeature("skins.gallery");

      setIsImporting(true);
      try {
        let imported = false;

        if (skin.type === "cape") {
          imported = Boolean(
            skin.capeUrl &&
              (await api.skins.importByUrl(
                authData.uuid,
                account.type,
                skin.capeUrl,
                "cape",
              )),
          );
        } else if (skin.type === "pack") {
          imported = Boolean(
            skin.skinUrl &&
              skin.capeUrl &&
              (
                await api.skins.importPack(
                  authData.uuid,
                  account.type,
                  skin.skinUrl,
                  skin.capeUrl,
                )
              ).ok,
          );
        } else {
          imported = Boolean(
            skin.skinUrl &&
              (await api.skins.importByUrl(
                authData.uuid,
                account.type,
                skin.skinUrl,
                "skin",
              )),
          );
        }

        if (!imported) {
          showFailureToast(t("manageSkins.importError"), null, {
            channels: ["skins:"],
            subject: skin.name,
          });
          return;
        }

        void api.skins.catalog.download(skin.id).catch(ignoreFailure);

        const refreshed = await reload();

        if (!refreshed) {
          showFailureToast(t("manageSkins.importedNotShown"), null, {
            channels: ["skins:"],
            subject: skin.name,
            fallbackDescription: t("manageSkins.importedNotShownHint"),
          });
          return;
        }

        toast.success(t("manageSkins.imported"), {
          subject: skin.name,
        });
        onModeChange("wardrobe");
      } catch (error) {
        showFailureToast(t("manageSkins.importError"), error, {
          channels: ["skins:"],
          subject: skin.name,
        });
      } finally {
        setIsImporting(false);
      }
    },
    [account, authData, reload, t, onModeChange],
  );

  const openCatalog = useCallback(
    () => onModeChange("catalog", { byPlayer: true }),
    [onModeChange],
  );

  return (
    <div className="flex h-full min-h-0 flex-col gap-3">
      <WardrobeHeader
        mode={mode}
        onModeChange={(next) => onModeChange(next, { byPlayer: true })}
      />

      <div className="min-h-0 flex-1">
        {mode === "catalog" ? (
          <CatalogPanel
            onImport={handleImportFromCatalog}
            isOnline={isInternetOnline}
            disabled={isImporting || !data || !account || !authData}
            backendToken={backendToken}
            initialSkinId={deepLinkSkinId}
            playerSkinUrl={
              data?.skins.skins.find((skin) => skin.id === data.activeSkin)?.url
            }
          />
        ) : status === "loading" ? (
          <WardrobeBodySkeleton />
        ) : !data || !account || !authData ? (
          <Empty className="surface-lit h-full rounded-xl bg-surface-2">
            <EmptyHeader>
              <GrubieMedia icon={ShieldAlert} mood="broken" />
              <EmptyTitle>{t("manageSkins.loadErrorTitle")}</EmptyTitle>
              <EmptyDescription>
                {t("manageSkins.loadErrorHint")}
              </EmptyDescription>
            </EmptyHeader>
            <EmptyContent>
              <Button
                variant="outline"
                size="sm"
                disabled={isRetrying}
                onClick={() => void handleRetry()}
              >
                {isRetrying ? (
                  <Loader2 className="animate-spin" />
                ) : (
                  <RefreshCw />
                )}
                {t("common.retry")}
              </Button>
            </EmptyContent>
          </Empty>
        ) : (
          <WardrobePanel
            data={data}
            setData={setData}
            reload={reload}
            account={account}
            authData={authData}
            isInternetOnline={isInternetOnline}
            canUseSkinService={canUseSkinService}
            onOpenCatalog={openCatalog}
          />
        )}
      </div>
    </div>
  );
}
