import { useEffect, useMemo, useRef, useState } from "react";
import { getDefaultStore, useAtomValue } from "jotai";
import { selectAtom } from "jotai/utils";
import { useTranslation } from "react-i18next";
import {
  DEFAULT_SETTINGS,
  resolveCloseToTray,
  shouldAskOnClose,
} from "@/types/Settings";
import type { TrayAction, TrayLabels } from "@/types/Tray";
import {
  buildTrayModel,
  recentTrayInstances,
  type TrayInstanceSource,
} from "@renderer/features/tray/trayModel";
import { latestScreenshot } from "@renderer/features/instances/InstanceCover";
import { useInstanceDataRevision } from "@renderer/features/instances/instanceRevision";
import { toFileUrl } from "@renderer/utilities/exportVersion";
import {
  appUpdateAtom,
  readyVersion,
} from "@renderer/features/appUpdate/appUpdate";
import { runGame } from "@renderer/features/launch/runGame";
import { navigate } from "@renderer/navigation/navigate";
import {
  consolesAtom,
  friendSocketAtom,
  groupsAtom,
  installActiveAtom,
  settingsAtom,
  versionsAtom,
  voiceCallAtom,
  voiceSessionAtom,
} from "@renderer/stores/atoms";
import {
  voiceDisconnect,
  voiceSetDeafened,
  voiceSetMicMuted,
} from "@renderer/utilities/voiceClient";
import { ignoreFailure } from "@renderer/utilities/ignoreFailure";
import { countFeature } from "@renderer/features/usage/usage";

const api = window.api;

const trayVoiceAtom = selectAtom(
  voiceSessionAtom,
  (session) => ({
    state: session.state,
    roomId: session.roomId,
    roomName: session.roomName,
    isMicMuted: session.isMicMuted,
    isDeafened: session.isDeafened,
    connectedAt: session.connectedAt,
    participantCount: session.participants.length,
  }),
  (a, b) =>
    a.state === b.state &&
    a.roomId === b.roomId &&
    a.roomName === b.roomName &&
    a.isMicMuted === b.isMicMuted &&
    a.isDeafened === b.isDeafened &&
    a.connectedAt === b.connectedAt &&
    a.participantCount === b.participantCount,
);

type TraySource = TrayInstanceSource & { folder: string };
type Shot = { path: string; url: string };

function useTrayShots(sources: TraySource[]): Record<string, Shot> {
  const revision = useInstanceDataRevision();
  const [shots, setShots] = useState<Record<string, Shot>>({});
  const wanted = useMemo(
    () =>
      recentTrayInstances(sources).filter(
        (source) => !source.image && source.folder,
      ),
    [sources],
  );

  useEffect(() => {
    let alive = true;
    void Promise.all(
      wanted.map(
        async (source) =>
          [source.name, await latestScreenshot(source.folder, revision)] as const,
      ),
    ).then((found) => {
      if (!alive) return;
      setShots((previous) => {
        const next: Record<string, Shot> = {};
        for (const [name, path] of found) {
          if (!path) continue;
          next[name] =
            previous[name]?.path === path
              ? previous[name]
              : { path, url: toFileUrl(path) };
        }
        const same =
          Object.keys(next).length === Object.keys(previous).length &&
          Object.entries(next).every(([name, shot]) => previous[name] === shot);
        return same ? previous : next;
      });
    });
    return () => {
      alive = false;
    };
  }, [wanted, revision]);

  return shots;
}

async function launchFromTray(versionName: string): Promise<void> {
  const store = getDefaultStore();
  const version = store
    .get(versionsAtom)
    .find((item) => item.version.name === versionName);

  if (!version) {
    void api.other.restoreWindow();
    return;
  }

  countFeature("launch.tray");
  await runGame({ version });

  const started = store
    .get(consolesAtom)
    .consoles.some(
      (console) =>
        console.versionName === versionName && console.status === "running",
    );
  if (!started) void api.other.restoreWindow();
}

function answerCall(event: "voiceCallAccept" | "voiceCallDecline"): void {
  const store = getDefaultStore();
  const call = store.get(voiceCallAtom);
  if (call.status !== "incoming" || !call.callId) return;

  if (event === "voiceCallAccept") countFeature("voice.answer");
  store.get(friendSocketAtom)?.emit(event, { callId: call.callId });
}

export function TrayHost() {
  const { t, i18n } = useTranslation();
  const versions = useAtomValue(versionsAtom);
  const consoles = useAtomValue(consolesAtom);
  const session = useAtomValue(trayVoiceAtom);
  const call = useAtomValue(voiceCallAtom);
  const groups = useAtomValue(groupsAtom);
  const settings = useAtomValue(settingsAtom);
  const updateVersion = readyVersion(useAtomValue(appUpdateAtom));
  const isInstallActive = useAtomValue(installActiveAtom);
  const lastPushed = useRef("");
  const sources = useMemo<TraySource[]>(
    () =>
      versions.map((item) => ({
        name: item.version.name,
        installed: item.hasManifest,
        lastLaunch: item.version.lastLaunch ?? null,
        image: item.version.image || null,
        minecraft: item.version.version.id,
        loader: item.version.loader.name,
        folder: item.versionPath,
      })),
    [versions],
  );
  const shots = useTrayShots(sources);

  const labels = useMemo<TrayLabels>(
    () => ({
      open: t("tray.open"),
      play: t("tray.play"),
      running: t("tray.running"),
      voice: t("tray.voice"),
      mute: t("tray.mute"),
      deafen: t("tray.deafen"),
      leave: t("tray.leave"),
      incoming: t("tray.incoming"),
      accept: t("tray.accept"),
      decline: t("tray.decline"),
      quit: t("tray.quit"),
      installUpdate: updateVersion
        ? t("tray.installUpdate", { version: updateVersion })
        : "",
      playing: t("tray.playing"),
      hintTitle: t("tray.hintTitle"),
      hintBody: t("tray.hintBody"),
    }),
    [t, i18n.language, updateVersion],
  );

  const model = useMemo(
    () =>
      buildTrayModel({
        lang: i18n.language,
        accent: settings.accent,
        themeId: settings.themeId,
        accentOverride: settings.accentOverride,
        installing: isInstallActive,
        instances: sources.map((source) => ({
          ...source,
          image: source.image || shots[source.name]?.url || null,
        })),
        running: consoles.consoles
          .filter((console) => console.status === "running")
          .map((console) => console.versionName),
        session,
        call,
        groupNames: new Map(groups.map((group) => [group._id, group.name])),
        closeToTray: resolveCloseToTray(settings.closeToTray, api.platform),
        askOnClose: shouldAskOnClose(settings.closeToTray, api.platform),
        updateVersion,
        labels,
      }),
    [
      call,
      consoles,
      groups,
      i18n.language,
      labels,
      session,
      settings.accent,
      settings.accentOverride,
      settings.themeId,
      isInstallActive,
      settings.closeToTray,
      shots,
      sources,
      updateVersion,
    ],
  );

  const isLoaded = settings !== DEFAULT_SETTINGS;

  useEffect(() => {
    if (!isLoaded) return;
    const serialized = JSON.stringify(model);
    if (serialized === lastPushed.current) return;
    lastPushed.current = serialized;
    void api.tray.update(model).catch(ignoreFailure);
  }, [isLoaded, model]);

  useEffect(
    () =>
      api.tray.onAction((action: TrayAction) => {
        const current = getDefaultStore().get(voiceSessionAtom);

        switch (action.type) {
          case "launch":
            void launchFromTray(action.versionName);
            break;
          case "toggleMute":
            void voiceSetMicMuted(!current.isMicMuted);
            break;
          case "toggleDeafen":
            void voiceSetDeafened(!current.isDeafened);
            break;
          case "leaveVoice":
            void voiceDisconnect();
            break;
          case "acceptCall":
            answerCall("voiceCallAccept");
            break;
          case "declineCall":
            answerCall("voiceCallDecline");
            break;
          case "openSettings":
            navigate({ name: "settings" });
            break;
        }
      }),
    [],
  );

  return null;
}
