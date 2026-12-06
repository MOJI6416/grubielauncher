import type { IVoiceCallState, IVoiceSessionState } from "@/types/Voice";
import { TRAY_MAX_INSTANCES, TrayLabels, TrayModel } from "@/types/Tray";
import { isVoiceLive, voiceRoomKind } from "@renderer/features/voice/roomModel";

export interface TrayInstanceSource {
  name: string;
  installed: boolean;
  lastLaunch?: Date | string | null;
  image?: string | null;
  minecraft?: string;
  loader?: string;
}

function launchedAt(value: Date | string | null | undefined): number {
  if (!value) return 0;
  const time = new Date(value).getTime();
  return Number.isFinite(time) ? time : 0;
}

export function recentTrayInstances<T extends TrayInstanceSource>(
  instances: T[],
): T[] {
  return instances
    .filter((instance) => instance.installed && instance.name)
    .sort(
      (a, b) =>
        launchedAt(b.lastLaunch) - launchedAt(a.lastLaunch) ||
        a.name.localeCompare(b.name),
    )
    .slice(0, TRAY_MAX_INSTANCES);
}

export function buildTrayModel({
  lang,
  accent,
  themeId,
  accentOverride = "",
  installing = false,
  instances,
  running,
  session,
  call,
  groupNames,
  closeToTray,
  askOnClose = false,
  updateVersion = null,
  labels,
}: {
  lang: string;
  accent: string;
  themeId: string;
  accentOverride?: string;
  installing?: boolean;
  instances: TrayInstanceSource[];
  running: string[];
  session: Pick<
    IVoiceSessionState,
    | "state"
    | "roomId"
    | "roomName"
    | "isMicMuted"
    | "isDeafened"
    | "connectedAt"
  > & { participantCount: number };
  call: IVoiceCallState;
  groupNames: ReadonlyMap<string, string>;
  closeToTray: boolean;
  askOnClose?: boolean;
  updateVersion?: string | null;
  labels: TrayLabels;
}): TrayModel {
  const playing = [...new Set(running)];
  const runningSet = new Set(playing);

  const recent = recentTrayInstances(instances).map((instance) => ({
    name: instance.name,
    running: runningSet.has(instance.name),
    ...(instance.image ? { image: instance.image } : {}),
    ...(instance.minecraft ? { minecraft: instance.minecraft } : {}),
    ...(instance.loader ? { loader: instance.loader } : {}),
  }));

  const voice = isVoiceLive(session.state)
    ? {
        title:
          voiceRoomKind(session.roomId) === "direct"
            ? session.roomName
            : (groupNames.get(session.roomId) ?? session.roomName),
        muted: session.isMicMuted,
        deafened: session.isDeafened,
        since: session.connectedAt,
        participants: session.participantCount,
      }
    : null;

  return {
    lang,
    accent,
    themeId,
    accentOverride,
    installing,
    closeToTray,
    askOnClose,
    instances: recent,
    playing,
    voice,
    incomingCall:
      call.status === "incoming" && call.peer
        ? { nickname: call.peer.nickname }
        : null,
    updateVersion,
    labels,
  };
}
