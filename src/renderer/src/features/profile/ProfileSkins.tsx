import { getDefaultStore } from "jotai";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Download, Shirt } from "@/components/icons";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useReducedMotionPreference } from "@/lib/motionPreference";
import { cn } from "@/lib/utils";
import type { ICatalogSkin } from "@/types/SkinManager";
import { Hint } from "@renderer/components/Hint";
import { CatalogPreview } from "@renderer/features/skins/CatalogPreview";
import { LiveSkin } from "@renderer/features/skins/LiveSkin";
import {
  catalogDisplayName,
  catalogPreviewSkinUrl,
} from "@renderer/features/skins/catalogQuery";
import { catalogStatus } from "@renderer/features/skins/catalogStatus";
import { navigate } from "@renderer/navigation/navigate";
import { pendingSkinDeepLinkAtom } from "@renderer/stores/atoms";
import { formatCompactNumber } from "@renderer/utilities/numbers";
import {
  ProfileShelf,
  type ShelfSource,
  type ShelfTexts,
} from "./ProfileShelf";
import { SKIN_SHELF_GRID, SkinCardsSkeleton } from "./ProfileSkeleton";
import { useOwnSkins } from "./useProfileData";

const FRONT_YAW = 0.45;
const BACK_YAW = Math.PI + FRONT_YAW;
const PREVIEW_SIZE = 128;

function openInCatalog(id: string) {
  getDefaultStore().set(pendingSkinDeepLinkAtom, id);
  navigate({ name: "wardrobe", view: "catalog" });
}

function SkinCard({
  item,
  modelSkinUrl,
}: {
  item: ICatalogSkin;
  modelSkinUrl?: string;
}) {
  const { t } = useTranslation();
  const reducedMotion = useReducedMotionPreference();
  const [isPointed, setPointed] = useState(false);
  const status = item.status ?? "approved";
  const isPublic = status === "approved";
  const name = catalogDisplayName(item.name);

  return (
    <Hint
      content={item.rejectionReason || name}
      variant="text"
      truncatedOnly={!item.rejectionReason}
    >
      <button
        type="button"
        aria-disabled={!isPublic}
        onClick={isPublic ? () => openInCatalog(item.id) : undefined}
        onPointerEnter={() => setPointed(true)}
        onPointerLeave={() => setPointed(false)}
        className={cn(
          "surface-lit relative flex min-w-0 flex-col items-center gap-1.5 rounded-xl bg-surface-1 p-2 transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
          isPublic ? "hover:bg-surface-3" : "cursor-default",
        )}
      >
        <LiveSkin
          active={!reducedMotion}
          spin={isPointed}
          facing={item.type === "skin" ? FRONT_YAW : BACK_YAW}
          skinUrl={catalogPreviewSkinUrl(item, modelSkinUrl)}
          capeUrl={item.capeUrl}
          model={item.model ?? "auto"}
          className="h-32 w-full"
        >
          <span className="relative flex size-full items-center justify-center">
            <CatalogPreview item={item} size={PREVIEW_SIZE} />
          </span>
        </LiveSkin>
        <span className="w-full truncate text-center text-xs text-foreground">
          {name}
        </span>
        <span className="flex h-4 items-center gap-1 text-xs text-faint tabular-nums">
          <Download className="size-3" />
          {formatCompactNumber(item.downloads ?? 0)}
        </span>
        {isPublic ? null : (
          <Badge
            variant="secondary"
            className={cn(
              "absolute top-1.5 right-1.5 rounded-lg bg-surface-3",
              catalogStatus(status).tone,
            )}
          >
            {t(catalogStatus(status).key)}
          </Badge>
        )}
      </button>
    </Hint>
  );
}

function SkinShelf({
  items,
  source,
  ...texts
}: ShelfTexts & { items: ICatalogSkin[]; source: ShelfSource }) {
  const modelSkinUrl = useMemo(
    () => items.find((item) => item.skinUrl)?.skinUrl ?? undefined,
    [items],
  );

  return (
    <ProfileShelf
      {...texts}
      icon={Shirt}
      source={source}
      skeleton={<SkinCardsSkeleton />}
      isEmpty={items.length === 0}
      downloads={items.reduce((sum, item) => sum + (item.downloads ?? 0), 0)}
    >
      <div className={SKIN_SHELF_GRID}>
        {items.map((item) => (
          <SkinCard key={item.id} item={item} modelSkinUrl={modelSkinUrl} />
        ))}
      </div>
    </ProfileShelf>
  );
}

export function ProfilePublicSkins({
  nickname,
  items,
  source,
}: {
  nickname: string;
  items: ICatalogSkin[];
  source: ShelfSource;
}) {
  const { t } = useTranslation();

  return (
    <SkinShelf
      title={t("profile.publicSkins", { nickname })}
      items={items}
      source={source}
      errorText={t("profile.publicSkinsError")}
      emptyText={t("profile.publicSkinsEmpty")}
    />
  );
}

export function ProfileOwnSkins() {
  const { t } = useTranslation();
  const skins = useOwnSkins();

  return (
    <SkinShelf
      title={t("profile.ownSkins")}
      items={skins.data ?? []}
      source={{
        isLoading: skins.isPending && skins.fetchStatus !== "idle",
        isError: skins.isError,
        onRetry: () => void skins.refetch(),
      }}
      errorText={t("profile.ownShelfError")}
      emptyText={t("profile.ownSkinsEmpty")}
      emptyAction={
        <Button
          variant="outline"
          size="sm"
          onClick={() => navigate({ name: "wardrobe" })}
        >
          <Shirt />
          {t("manageSkins.tabMine")}
        </Button>
      }
    />
  );
}
