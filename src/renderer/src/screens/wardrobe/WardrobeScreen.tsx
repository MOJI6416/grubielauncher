import { useTranslation } from "react-i18next";
import { useAtomValue } from "jotai";
import { CloudOff, ExternalLink } from "@/components/icons";
import { Button } from "@/components/ui/button";
import {
  Empty,
  EmptyContent,
  EmptyTitle,
  EmptyHeader,
} from "@/components/ui/empty";
import { LITTLESKIN_CLOSET_URL } from "@/shared/config";
import { ManageSkins } from "@renderer/components/ManageSkins";
import { PageHeader } from "@renderer/components/layout/PageHeader";
import { accountAtom, internetAtom, networkAtom } from "@renderer/stores/atoms";
import { canOpenSkinManagerForAccount } from "@renderer/utilities/connectivity";
import { navigate } from "@renderer/navigation/navigate";
import type { WardrobeView } from "@renderer/navigation/routes";
import { countFeature } from "@renderer/features/usage/usage";
import { accountAuthServer } from "@renderer/features/accounts/identity";
import { GrubieMedia } from "@renderer/features/grubie/GrubieMedia";

const api = window.api;

export function WardrobeScreen({ view }: { view?: WardrobeView }) {
  const { t } = useTranslation();
  const account = useAtomValue(accountAtom);
  const isInternetOnline = useAtomValue(internetAtom);
  const isBackendOnline = useAtomValue(networkAtom);

  const canManage = canOpenSkinManagerForAccount(account?.type, {
    isInternetOnline,
    isBackendOnline,
  });

  if (!canManage) {
    const isExternal =
      account?.type === "elyby" ||
      account?.type === "littleskin" ||
      account?.type === "yggdrasil";
    const serverSite = account ? accountAuthServer(account)?.origin : undefined;

    return (
      <div className="flex h-full min-h-0 flex-col gap-3">
        <PageHeader title={t("shell.nav.wardrobe")} />
        <Empty className="surface-lit min-h-0 flex-1 rounded-xl bg-surface-2 px-8">
          <EmptyHeader>
            <GrubieMedia icon={CloudOff} mood="offline" />
            <EmptyTitle>
              {isExternal
                ? t("app.internetUnavailable")
                : t("app.backendUnavailable")}
            </EmptyTitle>
          </EmptyHeader>
          {isExternal && (
            <EmptyContent>
              <Button
                variant="outline"
                size="sm"
                onClick={() =>
                  void api.shell.openExternal(
                    account?.type === "littleskin"
                      ? LITTLESKIN_CLOSET_URL
                      : account?.type === "yggdrasil" && serverSite
                        ? serverSite
                        : "https://ely.by/skins",
                  )
                }
              >
                <ExternalLink />
                {t("manageSkins.title")}
              </Button>
            </EmptyContent>
          )}
        </Empty>
      </div>
    );
  }

  return (
    <ManageSkins
      mode={view === "catalog" ? "catalog" : "wardrobe"}
      onModeChange={(mode, options) => {
        if (mode === "catalog" && options?.byPlayer) {
          countFeature("wardrobe.catalog");
        }
        navigate(
          mode === "catalog"
            ? { name: "wardrobe", view: "catalog" }
            : { name: "wardrobe" },
          options?.replace ? { replace: true } : {},
        );
      }}
    />
  );
}
