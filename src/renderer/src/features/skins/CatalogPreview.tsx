import type { ICatalogSkin } from "@/types/SkinManager";
import { SkinHead } from "./SkinHead";

export function CatalogPreview({
  item,
  size,
}: {
  item: ICatalogSkin;
  size: number;
}) {
  const source =
    item.previewUrl ?? (item.type === "cape" ? item.capeUrl : null);

  if (source) {
    return (
      <img
        src={source}
        alt=""
        loading="lazy"
        className="absolute inset-0 h-full w-full object-contain [image-rendering:pixelated]"
      />
    );
  }

  return (
    <SkinHead
      url={item.skinUrl}
      size={Math.min(48, size)}
      alt={item.name}
      className="relative"
    />
  );
}
