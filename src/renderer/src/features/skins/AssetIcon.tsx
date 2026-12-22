import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";
import type { GameAssets } from "./engine/gameAssets";
import { LEATHER_TINT } from "./engine/gear";
import { pixelsToDataUrl } from "./skinPixels";
import type { PixelImage } from "./skinTexture";
import { ignoreFailure } from "@renderer/utilities/ignoreFailure";

const icons = new Map<string, string>();

function tinted(image: PixelImage): PixelImage {
  const data = new Uint8ClampedArray(image.data);
  for (let at = 0; at < data.length; at += 4) {
    for (let channel = 0; channel < 3; channel += 1) {
      data[at + channel] = (data[at + channel] * LEATHER_TINT[channel]) / 255;
    }
  }

  return { ...image, data };
}

export function AssetIcon({
  assets,
  asset,
  className,
}: {
  assets: GameAssets;
  asset: string;
  className?: string;
}) {
  const key = `${assets.version}:${asset}`;
  const [url, setUrl] = useState(() => icons.get(key) ?? "");

  useEffect(() => {
    const known = icons.get(key);
    setUrl(known ?? "");
    if (known) return;

    let cancelled = false;
    void assets
      .image(asset)
      .then((image) => {
        if (!image) return;
        const shown = pixelsToDataUrl(
          asset.startsWith("icon.leather.") ? tinted(image) : image,
        );
        icons.set(key, shown);
        if (!cancelled) setUrl(shown);
      })
      .catch(ignoreFailure);

    return () => {
      cancelled = true;
    };
  }, [assets, asset, key]);

  return url ? (
    <img
      src={url}
      alt=""
      draggable={false}
      className={cn("size-5 [image-rendering:pixelated]", className)}
    />
  ) : (
    <span className={cn("size-5", className)} />
  );
}
