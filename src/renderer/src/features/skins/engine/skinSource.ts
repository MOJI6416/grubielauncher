import { decodeImagePixels } from "../skinPixels";
import { inferSkinModel } from "../skinTexture";
import type { SkinModel } from "./rig";
import { prepareCape, prepareSkin, type PreparedSkin } from "./texture";

export interface LoadedSkin {
  skin: PreparedSkin;
  model: SkinModel;
}

const CACHE_LIMIT = 48;

function remember<T>(load: (url: string) => Promise<T>) {
  const known = new Map<string, Promise<T>>();

  return (url: string): Promise<T> => {
    const cached = known.get(url);
    if (cached) {
      known.delete(url);
      known.set(url, cached);
      return cached;
    }

    const loading = load(url).catch((error: unknown) => {
      known.delete(url);
      throw error;
    });
    known.set(url, loading);
    if (known.size > CACHE_LIMIT) {
      const oldest = known.keys().next().value;
      if (oldest !== undefined) known.delete(oldest);
    }

    return loading;
  };
}

export const loadSkin = remember(async (url: string): Promise<LoadedSkin> => {
  const image = await decodeImagePixels(url);
  const skin = image && prepareSkin(image);
  if (!skin) throw new Error("The skin texture could not be read");

  return { skin, model: inferSkinModel(image) };
});

export const loadCape = remember(
  async (url: string): Promise<PreparedSkin> => {
    const image = await decodeImagePixels(url);
    const cape = image && prepareCape(image);
    if (!cape) throw new Error("The cape texture could not be read");

    return cape;
  },
);
