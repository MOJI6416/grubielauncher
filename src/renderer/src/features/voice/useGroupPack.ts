import { useCallback, useEffect, useState } from "react";
import type { IModpack } from "@/types/Backend";
import { ignoreFailure } from "@renderer/utilities/ignoreFailure";

const api = window.api;

export type GroupPackState =
  | { status: "loading" | "failed" | "gone" }
  | { status: "ready"; manifest: IModpack };

const LOADING: GroupPackState = { status: "loading" };
const loaded = new Map<string, IModpack>();

export function groupPackState(
  response: { status: string; data: IModpack | null } | null | undefined | void,
): GroupPackState {
  if (response?.data) return { status: "ready", manifest: response.data };
  return { status: response?.status === "not_found" ? "gone" : "failed" };
}

export function useGroupPack(code: string | undefined): {
  pack: GroupPackState;
  reload: () => void;
} {
  const [attempt, setAttempt] = useState(0);
  const [known, setKnown] = useState<{
    code?: string;
    pack: GroupPackState;
  }>({ pack: LOADING });

  useEffect(() => {
    if (!code) return;

    const cached = loaded.get(code);
    if (cached) {
      setKnown({ code, pack: { status: "ready", manifest: cached } });
      return;
    }

    let active = true;
    setKnown({ code, pack: LOADING });
    void api.backend
      .getModpack("", code)
      .catch(ignoreFailure)
      .then((response) => {
        const pack = groupPackState(response);
        if (pack.status === "ready") loaded.set(code, pack.manifest);
        if (active) setKnown({ code, pack });
      });

    return () => {
      active = false;
    };
  }, [attempt, code]);

  const reload = useCallback(() => setAttempt((value) => value + 1), []);

  return { pack: known.code === code ? known.pack : LOADING, reload };
}
