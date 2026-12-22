import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ILocalProject,
  IVersion as ModVersion,
  ProjectType,
} from "@/types/ModManager";
import type { IUpdateCheckItem } from "@/types/Updates";
import { Loader } from "@/types/Loader";
import { entryKey } from "./entries";
import { UpdateState, isCheckableProject } from "./updates";
import {
  buildUpdateItems,
  chunkUpdateItems,
  holdOutsideChannel,
  readUpdateVerdicts,
} from "./updateQuery";
import type { UpdateChannel } from "@/shared/updateChannel";
import { ignoreFailure } from "@renderer/utilities/ignoreFailure";
import { countFeature } from "@renderer/features/usage/usage";

const api = window.api;

const RETRY_UNKNOWN_MS = 60_000;

const cache = new Map<string, UpdateState>();
const unknownAt = new Map<string, number>();

export function needsCheck(key: string, now = Date.now()): boolean {
  const state = cache.get(key);
  if (!state) return true;
  if (state.status !== "unknown") return false;

  return now - (unknownAt.get(key) ?? 0) >= RETRY_UNKNOWN_MS;
}

export function rememberState(
  key: string,
  state: UpdateState,
  now = Date.now(),
): void {
  cache.set(key, state);
  if (state.status === "unknown") unknownAt.set(key, now);
  else unknownAt.delete(key);
}

function cacheKey(
  key: string,
  versionId: string,
  gameVersion: string,
  loader: Loader | string,
  channel: UpdateChannel,
): string {
  return `${key}|${versionId}|${gameVersion}|${loader}|${channel}`;
}

export interface UpdateCheckResult {
  states: Map<string, UpdateState>;
  updatable: Set<string>;
  unavailable: Set<string>;
  unchecked: Set<string>;
  latest: Map<string, ModVersion>;
  held: Map<string, ModVersion>;
  isChecking: boolean;
  checked: number;
  pending: number;
  check: (force?: boolean) => void;
}

export function useUpdateCheck({
  mods,
  projectType,
  gameVersion,
  loader,
  channel,
  enabled,
  keepsUpdate,
}: {
  mods: ILocalProject[];
  projectType: ProjectType;
  gameVersion: string | undefined;
  loader: Loader | string;
  channel: UpdateChannel;
  enabled: boolean;
  keepsUpdate?: (
    current: NonNullable<ILocalProject["version"]>,
    next: ModVersion,
  ) => Promise<boolean>;
}): UpdateCheckResult {
  const [revision, setRevision] = useState(0);
  const [isChecking, setIsChecking] = useState(false);
  const [failedRuns, setFailedRuns] = useState(0);
  const runIdRef = useRef(0);

  const checkable = useMemo(
    () => mods.filter((mod) => isCheckableProject(mod)),
    [mods],
  );

  const targets = useMemo(
    () => checkable.filter((mod) => mod.projectType === projectType),
    [checkable, projectType],
  );

  const signature = checkable
    .map(
      (mod) =>
        `${mod.provider}:${mod.id}:${mod.version?.id ?? ""}:${mod.loader ?? ""}`,
    )
    .join(",");

  const run = useCallback(async (force = false) => {
    if (!gameVersion) return;

    const groups = new Map<string, IUpdateCheckItem[]>();
    for (const mod of checkable) {
      const modLoader = String(mod.loader ?? loader);
      const group = groups.get(modLoader) ?? [];
      group.push(...buildUpdateItems([mod]));
      groups.set(modLoader, group);
    }

    const keyOf = (item: IUpdateCheckItem, groupLoader: string) =>
      cacheKey(
        entryKey(item.provider, item.id),
        item.versionId ?? "",
        gameVersion,
        groupLoader,
        channel,
      );

    if (force) {
      for (const [groupLoader, items] of groups) {
        for (const item of items) cache.delete(keyOf(item, groupLoader));
      }
      setRevision((value) => value + 1);
    }

    const pending = [...groups]
      .map(([groupLoader, items]) => ({
        groupLoader,
        missing: items.filter((item) => needsCheck(keyOf(item, groupLoader))),
      }))
      .filter((group) => group.missing.length > 0);

    if (pending.length === 0) {
      setIsChecking(false);
      return;
    }

    const runId = ++runIdRef.current;
    let hasFailed = false;
    setIsChecking(true);
    const modByKey = new Map(
      checkable.map((mod) => [entryKey(mod.provider, mod.id), mod]),
    );

    for (const { groupLoader, missing } of pending) {
      for (const chunk of chunkUpdateItems(missing)) {
        if (runId !== runIdRef.current) return;

        const response = await api.backend
          .checkUpdates({
            gameVersion,
            loader: groupLoader,
            channel,
            items: chunk,
          })
          .catch(ignoreFailure);

        if (runId !== runIdRef.current) return;

        if (!response) hasFailed = true;

        const verdicts = readUpdateVerdicts(chunk, response?.items);
        const outcomes =
          response && !response.channel && channel !== "alpha"
            ? holdOutsideChannel(verdicts, channel)
            : verdicts;
        const versionByKey = new Map(
          chunk.map((item) => [
            entryKey(item.provider, item.id),
            item.versionId ?? "",
          ]),
        );
        for (const [key, state] of outcomes) {
          const current = modByKey.get(key)?.version;
          const kept =
            !keepsUpdate ||
            state.status !== "update" ||
            !state.latest ||
            !current ||
            (await keepsUpdate(current, state.latest));
          if (runId !== runIdRef.current) return;
          rememberState(
            cacheKey(
              key,
              versionByKey.get(key) ?? "",
              gameVersion,
              groupLoader,
              channel,
            ),
            kept ? state : { status: "current", latest: null },
          );
        }
        setRevision((value) => value + 1);
      }
    }

    if (runId !== runIdRef.current) return;
    setIsChecking(false);
    if (hasFailed) setFailedRuns((value) => value + 1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [channel, gameVersion, keepsUpdate, loader, signature]);

  useEffect(() => {
    if (!enabled) {
      runIdRef.current += 1;
      setIsChecking(false);
      return;
    }

    void run();

    return () => {
      runIdRef.current += 1;
    };
  }, [enabled, run]);

  useEffect(() => {
    if (!enabled || failedRuns === 0) return;

    const timer = window.setTimeout(() => void run(), RETRY_UNKNOWN_MS);
    return () => window.clearTimeout(timer);
  }, [enabled, failedRuns, run]);

  return useMemo(() => {
    const states = new Map<string, UpdateState>();
    const updatable = new Set<string>();
    const unavailable = new Set<string>();
    const unchecked = new Set<string>();
    const latest = new Map<string, ModVersion>();
    const held = new Map<string, ModVersion>();
    let checked = 0;

    if (gameVersion) {
      for (const mod of targets) {
        const id = entryKey(mod.provider, mod.id);
        const state = cache.get(
          cacheKey(
            id,
            mod.version?.id ?? "",
            gameVersion,
            mod.loader ?? loader,
            channel,
          ),
        );
        if (!state) continue;

        checked += 1;
        states.set(id, state);

        if (state.status === "update" && state.latest) {
          if (mod.pinned) {
            held.set(id, state.latest);
          } else {
            updatable.add(id);
            latest.set(id, state.latest);
          }
        }
        if (state.status === "unavailable") unavailable.add(id);
        if (state.status === "unknown") unchecked.add(id);
      }
    }

    return {
      states,
      updatable,
      unavailable,
      unchecked,
      latest,
      held,
      isChecking,
      checked,
      pending: targets.length - checked,
      check: (force?: boolean) => {
        if (force) countFeature("mods.updateCheck");
        void run(force);
      },
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [targets, gameVersion, loader, channel, isChecking, revision, run]);
}

export function forgetUpdateCache(): void {
  cache.clear();
  unknownAt.clear();
}
