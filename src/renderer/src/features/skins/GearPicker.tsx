import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Loader2, PackageX, Shield, X } from "@/components/icons";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";
import { Hint } from "@renderer/components/Hint";
import { AssetIcon } from "./AssetIcon";
import type { GameAssets } from "./engine/gameAssets";
import {
  ARMOR_MATERIALS,
  ARMOR_PIECES,
  HAND_ITEMS,
  hasArmorTexture,
  hasItemTexture,
  type ArmorPiece,
  type Hand,
  type Outfit,
} from "./engine/gear";
import type { GameAssetsState } from "./useGameAssets";

const PIECE_ICONS: Record<ArmorPiece, string> = {
  helmet: "helmet",
  chest: "chestplate",
  legs: "leggings",
  boots: "boots",
};

function Choice({
  label,
  selected,
  onSelect,
  children,
}: {
  label: string;
  selected: boolean;
  onSelect: () => void;
  children: ReactNode;
}) {
  return (
    <Hint content={label}>
      <button
        type="button"
        aria-pressed={selected}
        aria-label={label}
        onClick={onSelect}
        className={cn(
          "flex size-8 items-center justify-center rounded-lg text-muted-foreground transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
          selected
            ? "bg-row-selected text-foreground"
            : "bg-surface-3 hover:bg-accent",
        )}
      >
        {children}
      </button>
    </Hint>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div role="group" aria-label={label} className="grid gap-1.5">
      <span className="text-xs font-medium text-muted-foreground">{label}</span>
      <div className="grid grid-cols-7 gap-1">{children}</div>
    </div>
  );
}

function HandRow({
  assets,
  hand,
  outfit,
  onChange,
}: {
  assets: GameAssets;
  hand: Hand;
  outfit: Outfit;
  onChange: (outfit: Outfit) => void;
}) {
  const { t } = useTranslation();
  const items = HAND_ITEMS.filter((item) => hasItemTexture(assets, item));

  return (
    <Row label={t(`skin3d.gear.${hand}`)}>
      <Choice
        label={t("skin3d.gear.empty")}
        selected={outfit[hand] === null}
        onSelect={() => onChange({ ...outfit, [hand]: null })}
      >
        <X className="size-4" />
      </Choice>
      {items.map((item) => (
        <Choice
          key={item}
          label={t(`skin3d.items.${item}`)}
          selected={outfit[hand] === item}
          onSelect={() => onChange({ ...outfit, [hand]: item })}
        >
          {item === "shield" ? (
            <Shield className="size-4" />
          ) : (
            <AssetIcon assets={assets} asset={`item.${item}`} />
          )}
        </Choice>
      ))}
    </Row>
  );
}

export function GearPicker({
  state,
  outfit,
  onChange,
}: {
  state: GameAssetsState;
  outfit: Outfit;
  onChange: (outfit: Outfit) => void;
}) {
  const { t } = useTranslation();

  if (state.status === "missing") return <GameMissing />;
  if (state.status !== "ready") {
    return (
      <div className="flex h-24 items-center justify-center text-muted-foreground">
        <Loader2 className="size-5 animate-spin" />
      </div>
    );
  }

  const { assets } = state;
  const materials = ARMOR_MATERIALS.filter((material) =>
    hasArmorTexture(assets, material),
  );
  const { armor } = outfit;

  return (
    <div className="grid gap-3">
      <HandRow
        assets={assets}
        hand="right"
        outfit={outfit}
        onChange={onChange}
      />
      <HandRow
        assets={assets}
        hand="left"
        outfit={outfit}
        onChange={onChange}
      />

      <Row label={t("skin3d.gear.armor")}>
        <Choice
          label={t("skin3d.gear.empty")}
          selected={armor === null}
          onSelect={() => onChange({ ...outfit, armor: null })}
        >
          <X className="size-4" />
        </Choice>
        {materials.map((material) => (
          <Choice
            key={material}
            label={t(`skin3d.armor.${material}`)}
            selected={armor === material}
            onSelect={() =>
              onChange({
                ...outfit,
                armor: material,
                pieces:
                  outfit.pieces.length > 0 ? outfit.pieces : [...ARMOR_PIECES],
              })
            }
          >
            <AssetIcon assets={assets} asset={`icon.${material}.chestplate`} />
          </Choice>
        ))}
      </Row>

      {armor ? (
        <Row label={t("skin3d.gear.pieces")}>
          {ARMOR_PIECES.map((piece) => {
            const worn = outfit.pieces.includes(piece);

            return (
              <Choice
                key={piece}
                label={t(`skin3d.pieces.${piece}`)}
                selected={worn}
                onSelect={() =>
                  onChange({
                    ...outfit,
                    pieces: ARMOR_PIECES.filter((other) =>
                      other === piece ? !worn : outfit.pieces.includes(other),
                    ),
                  })
                }
              >
                <AssetIcon
                  assets={assets}
                  asset={`icon.${armor}.${PIECE_ICONS[piece]}`}
                />
              </Choice>
            );
          })}
        </Row>
      ) : null}

      <label className="flex items-center justify-between gap-3 text-sm">
        {t("skin3d.gear.enchanted")}
        <Switch
          checked={outfit.enchanted}
          onCheckedChange={(enchanted) => onChange({ ...outfit, enchanted })}
        />
      </label>
    </div>
  );
}

export function GameMissing() {
  const { t } = useTranslation();

  return (
    <div className="flex items-start gap-2.5">
      <PackageX className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
      <div className="grid gap-0.5">
        <p className="text-sm font-medium">{t("skin3d.noGame")}</p>
        <p className="text-xs text-muted-foreground">
          {t("skin3d.noGameHint")}
        </p>
      </div>
    </div>
  );
}
