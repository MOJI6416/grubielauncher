import { useCallback, useEffect, useRef } from "react";
import { getDefaultStore, useAtomValue } from "jotai";
import { useTranslation } from "react-i18next";
import { toast } from "@renderer/utilities/toast";
import { Trophy } from "@/components/icons";
import type { CompanionSession } from "@/shared/companion";
import {
  accountAtom,
  accountsAtom,
  authDataAtom,
} from "@renderer/stores/atoms";
import {
  evaluateAchievements,
  type IAchievementDef,
} from "@renderer/utilities/achievements";
import { fetchMergedAchievementStats } from "@renderer/utilities/achievementStats";
import {
  ensureAccountSession,
  isAccountSessionRefreshError,
} from "@renderer/utilities/accountSession";
import { ignoreFailure } from "@renderer/utilities/ignoreFailure";
import { playAchievementSound } from "@renderer/utilities/sounds";
import { useLatestRef } from "@renderer/utilities/useLatestRef";

const api = window.api;
const LIVE_CHECK_MS = 30_000;

async function syncPlaytime(): Promise<IAchievementDef[]> {
  const store = getDefaultStore();
  const auth = store.get(authDataAtom);
  let account = store.get(accountAtom);
  if (!auth?.sub || !account || !account.accessToken) return [];

  const queue = await api.statistics.getSyncQueue();
  const mine = queue.filter(
    (entry) => entry.sub === auth.sub && entry.seconds > 0,
  );
  if (mine.length === 0) return [];

  if (account.type !== "plain") {
    const refreshed = await ensureAccountSession({
      accounts: store.get(accountsAtom),
      authData: auth,
      selectedAccount: account,
      setAccounts: (next) => store.set(accountsAtom, next),
      setSelectedAccount: (next) => store.set(accountAtom, next),
    });
    account = refreshed.account;
  }

  const user = await api.backend.getUser(account.accessToken || "", auth.sub);
  if (!user) return [];

  const playTime =
    user.playTime + mine.reduce((sum, entry) => sum + entry.seconds, 0);

  let unlocked: IAchievementDef[] = [];
  try {
    const { stats } = await fetchMergedAchievementStats(account);
    unlocked = evaluateAchievements(stats, playTime, user.achievements)
      .filter((progress) => progress.unlocked)
      .map((progress) => progress.def);
  } catch {}
  const fresh = unlocked.filter((def) => !user.achievements.includes(def.id));

  const saved = await api.backend.updateUser(
    account.accessToken || "",
    user._id,
    {
      playTime,
      ...(fresh.length > 0
        ? { achievements: unlocked.map((def) => def.id) }
        : {}),
    },
  );
  if (!saved) return [];

  await api.statistics.resolveSyncEntries(mine.map((entry) => entry.id));
  return fresh;
}

async function checkLive(): Promise<IAchievementDef[]> {
  const store = getDefaultStore();
  const auth = store.get(authDataAtom);
  const account = store.get(accountAtom);
  if (!auth?.sub || !account?.accessToken) return [];

  const user = await api.backend.getUser(account.accessToken, auth.sub);
  if (!user) return [];

  const { stats } = await fetchMergedAchievementStats(account);
  const unlocked = evaluateAchievements(
    stats,
    user.playTime,
    user.achievements,
  )
    .filter((progress) => progress.unlocked)
    .map((progress) => progress.def);
  const fresh = unlocked.filter((def) => !user.achievements.includes(def.id));
  if (fresh.length === 0) return [];

  const saved = await api.backend.updateUser(account.accessToken, user._id, {
    achievements: unlocked.map((def) => def.id),
  });
  return saved ? fresh : [];
}

export function AchievementsHost() {
  const { t } = useTranslation();
  const tRef = useLatestRef(t);
  const authData = useAtomValue(authDataAtom);
  const selectedAccount = useAtomValue(accountAtom);
  const chainRef = useRef<Promise<void>>(Promise.resolve());
  const syncWaitingRef = useRef(false);
  const liveBusyRef = useRef(false);
  const lastLiveRef = useRef(0);

  const announce = useCallback(
    (defs: IAchievementDef[], session: CompanionSession | null) => {
      if (defs.length === 0) return;

      for (const def of defs) {
        const name = tRef.current(`achievements.items.${def.id}.name`);
        const title = tRef.current("achievements.unlockedToast", { name });
        toast.success(tRef.current("achievements.unlockedTitle"), {
          id: `achievement:${def.id}`,
          subject: name,
          icon: <Trophy className="size-4 text-info" />,
        });
        if (!session) continue;
        void api.companion
          .pushToast(session.versionName, session.instance, {
            id: `achievement:${def.id}`,
            kind: "achievement",
            title: name,
            body: title,
            count: 1,
            actionable: false,
            meta: `+${def.points}`,
          })
          .catch(ignoreFailure);
      }
      playAchievementSound();
    },
    [tRef],
  );

  const enqueue = useCallback((task: () => Promise<void>) => {
    chainRef.current = chainRef.current.then(task);
  }, []);

  const requestSync = useCallback(() => {
    if (syncWaitingRef.current) return;
    syncWaitingRef.current = true;
    enqueue(async () => {
      syncWaitingRef.current = false;
      try {
        announce(await syncPlaytime(), null);
      } catch (error) {
        if (!isAccountSessionRefreshError(error)) console.error(error);
      }
    });
  }, [announce, enqueue]);

  useEffect(() => {
    requestSync();
  }, [authData, selectedAccount, requestSync]);

  useEffect(() => api.events.onPlaytimeRecorded(requestSync), [requestSync]);

  useEffect(
    () =>
      api.companion.onStats(({ session }) => {
        const now = Date.now();
        if (liveBusyRef.current || now - lastLiveRef.current < LIVE_CHECK_MS)
          return;
        lastLiveRef.current = now;
        liveBusyRef.current = true;
        enqueue(async () => {
          try {
            announce(await checkLive(), session);
          } catch (error) {
            console.warn("[achievements] live check failed", error);
          } finally {
            liveBusyRef.current = false;
          }
        });
      }),
    [announce, enqueue],
  );

  return null;
}
