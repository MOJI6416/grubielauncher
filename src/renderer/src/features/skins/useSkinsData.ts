import { useCallback, useEffect, useRef, useState } from "react";
import { useAtomValue } from "jotai";
import { SkinsData } from "@/types/SkinManager";
import {
  accountAtom,
  authDataAtom,
  pathsAtom,
} from "@renderer/stores/atoms";
import { wardrobeSyncedAtom } from "@renderer/features/sync/accountSync";
import { scheduleAccountSync } from "@renderer/features/sync/syncSchedule";

const api = window.api;

export type SkinsStatus = "loading" | "ready" | "error";

export function useSkinsData() {
  const paths = useAtomValue(pathsAtom);
  const account = useAtomValue(accountAtom);
  const authData = useAtomValue(authDataAtom);
  const wardrobeSynced = useAtomValue(wardrobeSyncedAtom);

  const [data, setLoadedData] = useState<SkinsData | null>(null);
  const [status, setStatus] = useState<SkinsStatus>("loading");

  const accessToken =
    account?.type === "microsoft"
      ? (authData?.auth?.accessToken ?? "")
      : (account?.accessToken ?? "");

  const load = useCallback(async () => {
    if (!account || !authData) return null;

    return await api.skins.load(
      paths.launcher,
      account.type as "microsoft" | "discord" | "elyby" | "littleskin" | "yggdrasil",
      authData.uuid || "",
      account.nickname || "",
      accessToken,
    );
  }, [account, authData, paths.launcher, accessToken]);

  const setData = useCallback((next: SkinsData | null) => {
    setLoadedData(next);
    scheduleAccountSync();
  }, []);

  useEffect(() => {
    let cancelled = false;
    setStatus("loading");

    void (async () => {
      try {
        const next = await load();
        if (cancelled) return;

        setLoadedData(next);
        setStatus(next ? "ready" : "error");
      } catch {
        if (cancelled) return;
        setStatus("error");
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [load]);

  const reload = useCallback(async () => {
    try {
      const next = await load();
      if (next) {
        setLoadedData(next);
        setStatus("ready");
      }
      return next;
    } catch {
      setStatus("error");
      return null;
    }
  }, [load]);

  const seenSync = useRef(wardrobeSynced);
  useEffect(() => {
    if (seenSync.current === wardrobeSynced) return;
    seenSync.current = wardrobeSynced;
    void reload();
  }, [reload, wardrobeSynced]);

  return {
    data,
    setData,
    status,
    reload,
    account,
    authData,
    backendToken: account?.accessToken,
  };
}
