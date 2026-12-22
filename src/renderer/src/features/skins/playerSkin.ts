import { useEffect, useState } from "react";
import { getDefaultStore, useAtomValue } from "jotai";
import type { IUser } from "@/types/IUser";
import type { ISkinData } from "@/types/Skin";
import {
  accountAtom,
  authDataAtom,
  internetAtom,
  networkAtom,
} from "@renderer/stores/atoms";
import { canLoadSkinPreviewForProvider } from "@renderer/utilities/connectivity";
import { ignoreFailure } from "@renderer/utilities/ignoreFailure";

const api = window.api;

export type SkinOwner = Pick<IUser, "platform" | "uuid" | "nickname">;

const KEPT_MS = 5 * 60 * 1000;
const CACHE_LIMIT = 200;

const cache = new Map<
  string,
  { at: number; loading: Promise<ISkinData | null> }
>();

const ownerKey = ({ platform, uuid, nickname }: SkinOwner) =>
  `${platform}:${uuid}:${nickname}`;

export function loadPlayerSkin(owner: SkinOwner): Promise<ISkinData | null> {
  const key = ownerKey(owner);
  const known = cache.get(key);
  if (known && Date.now() - known.at < KEPT_MS) return known.loading;

  const store = getDefaultStore();
  const account = store.get(accountAtom);
  const isOwn =
    account?.type === owner.platform && account.nickname === owner.nickname;
  const token =
    owner.platform === "microsoft"
      ? isOwn
        ? store.get(authDataAtom)?.auth?.accessToken
        : undefined
      : account?.accessToken;

  const loading = api.skin
    .get(owner.platform, owner.uuid, owner.nickname, token)
    .catch(ignoreFailure)
    .then((data) => {
      if (!data) cache.delete(key);
      return data ?? null;
    });
  if (cache.size >= CACHE_LIMIT) {
    const oldest = cache.keys().next().value;
    if (oldest !== undefined) cache.delete(oldest);
  }
  cache.set(key, { at: Date.now(), loading });

  return loading;
}

export function useCanLoadSkin(platform: IUser["platform"]): boolean {
  const isInternetOnline = useAtomValue(internetAtom);
  const isBackendOnline = useAtomValue(networkAtom);

  return canLoadSkinPreviewForProvider(platform, {
    isInternetOnline,
    isBackendOnline,
  });
}

export function usePlayerSkin(
  owner: SkinOwner,
  enabled: boolean,
): ISkinData | null {
  const canLoad = useCanLoadSkin(owner.platform);
  const { platform, uuid, nickname } = owner;
  const key = ownerKey(owner);
  const [loaded, setLoaded] = useState<{ key: string; skin: ISkinData } | null>(
    null,
  );
  const wanted = enabled && canLoad;

  useEffect(() => {
    if (!wanted) return;

    let cancelled = false;
    void loadPlayerSkin({ platform, uuid, nickname }).then((skin) => {
      if (!cancelled && skin) setLoaded({ key, skin });
    });

    return () => {
      cancelled = true;
    };
  }, [wanted, key, platform, uuid, nickname]);

  return loaded?.key === key ? loaded.skin : null;
}
