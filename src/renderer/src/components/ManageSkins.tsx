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
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PageHeader } from "@renderer/components/layout/PageHeader";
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
import { ignoreFailure } from "@renderer/utilities/ignoreFailure";
import { countFeature } from "@renderer/features/usage/usage";

const api = window.api;

export type ManageSkinsMode = "wardrobe" | "catalog";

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
      <PageHeader title={t("shell.nav.wardrobe")} />

      <Tabs
        value={mode}
        onValueChange={(next) =>
          onModeChange(next as ManageSkinsMode, { byPlayer: true })
        }
        className="shrink-0 gap-0 border-b border-border"
      >
        <TabsList
          variant="line"
          aria-label={t("shell.nav.wardrobe")}
          className="h-10 gap-0 p-0"
        >
          <TabsTrigger value="wardrobe">{t("manageSkins.tabMine")}</TabsTrigger>
          <TabsTrigger value="catalog">
            {t("manageSkins.tabCatalog")}
          </TabsTrigger>
        </TabsList>
      </Tabs>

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
          <div
            aria-busy
            className="grid h-full min-h-0 gap-3 lg:grid-cols-[minmax(0,5fr)_minmax(0,4fr)_300px]"
          >
            <div className="surface-lit grid min-h-0 grid-cols-[repeat(auto-fill,minmax(104px,1fr))] content-start gap-2 overflow-hidden rounded-xl bg-surface-2 p-2.5">
              {Array.from({ length: 8 }).map((_, index) => (
                <Skeleton key={index} className="h-26 w-full rounded-lg" />
              ))}
            </div>

            <Skeleton className="min-h-0 rounded-xl" />

            <div className="surface-lit flex min-h-0 flex-col gap-2.5 overflow-hidden rounded-xl bg-surface-2 p-3">
              <Skeleton className="h-4 w-32 shrink-0 rounded" />
              <Skeleton className="h-3 w-24 shrink-0 rounded" />
              <Skeleton className="h-9 w-full shrink-0 rounded-lg" />
              <Skeleton className="min-h-0 w-full flex-1 rounded-lg" />
            </div>
          </div>
        ) : !data || !account || !authData ? (
          <Empty className="surface-lit h-full rounded-xl bg-surface-2">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <ShieldAlert />
              </EmptyMedia>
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
