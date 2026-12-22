export interface IVoiceTokenResponse {
  token: string;
  url: string;
}

export interface IGroupUser {
  _id: string;
  nickname: string;
  image?: string | null;
}

export interface IGroup {
  _id: string;
  name: string;
  code: string;
  owner: IGroupUser;
  members: IGroupUser[];
  banned: IGroupUser[];
  isOwner: boolean;
  participantCount: number;
  voiceParticipants?: string[];
  packCode?: string | null;
}

export interface IGroupInvite {
  _id: string;
  group: {
    _id: string;
    name: string;
  };
  inviter: {
    _id: string;
    nickname: string;
    image?: string | null;
  };
  createdAt: string;
}

export type VoiceConnectionState =
  | "disconnected"
  | "connecting"
  | "connected"
  | "reconnecting";

export type VoiceQuality = "excellent" | "good" | "poor" | "lost" | "unknown";

export type VoiceMicIssue = "none" | "denied" | "missing" | "busy" | "failed";

export interface IVoiceParticipantState {
  identity: string;
  name: string;
  isLocal: boolean;
  isSpeaking: boolean;
  isMuted: boolean;
  volume: number;
  isLocallyMuted: boolean;
  isBlocked?: boolean;
  quality: VoiceQuality;
}

export type VoiceHotkey = "mute" | "deafen";

export interface IVoiceSessionState {
  state: VoiceConnectionState;
  roomId: string;
  roomName: string;
  isRoomOwner: boolean;
  participants: IVoiceParticipantState[];
  isMicMuted: boolean;
  isDeafened: boolean;
  connectedAt: number;
  quality: VoiceQuality;
  micIssue: VoiceMicIssue;
  isTransmitting: boolean;
  pttEnabled: boolean;
  pttPressed: boolean;
  pttBindLabel: string;
  isNoiseSuppressionActive: boolean;
}

export type VoiceCallStatus = "idle" | "outgoing" | "incoming";

export interface IVoiceCallPeer {
  _id: string;
  nickname: string;
  image?: string | null;
}

export interface IVoiceCallState {
  status: VoiceCallStatus;
  callId: string;
  peer: IVoiceCallPeer | null;
}

export const INITIAL_VOICE_CALL: IVoiceCallState = {
  status: "idle",
  callId: "",
  peer: null,
};

export const INITIAL_VOICE_SESSION: IVoiceSessionState = {
  state: "disconnected",
  roomId: "",
  roomName: "",
  isRoomOwner: false,
  participants: [],
  isMicMuted: false,
  isDeafened: false,
  connectedAt: 0,
  quality: "unknown",
  micIssue: "none",
  isTransmitting: false,
  pttEnabled: false,
  pttPressed: false,
  pttBindLabel: "",
  isNoiseSuppressionActive: false,
};

export interface VoiceOverlaySpeaker {
  id: string;
  name: string;
  initials: string;
  headUrl: string | null;
  isLocal: boolean;
}

export type OverlayCorner =
  | "top-left"
  | "top-right"
  | "bottom-left"
  | "bottom-right";

export const OVERLAY_CORNERS: OverlayCorner[] = [
  "top-left",
  "top-right",
  "bottom-left",
  "bottom-right",
];

export interface VoiceOverlayPlacement {
  corner: OverlayCorner;
  displayId: number;
}

export type OverlayToastKind = "message" | "invite" | "call";

export interface OverlayToast {
  id: string;
  kind: OverlayToastKind;
  title: string;
  body: string;
  initials: string;
  headUrl: string | null;
  action: string | null;
}

export interface VoiceOverlayState {
  visible: boolean;
  speakers: VoiceOverlaySpeaker[];
  toasts?: OverlayToast[];
  corner?: OverlayCorner;
  displayId?: number;
}

export interface OverlayDisplay {
  id: number;
  label: string;
  primary: boolean;
  width: number;
  height: number;
}

export const HIDDEN_VOICE_OVERLAY: VoiceOverlayState = {
  visible: false,
  speakers: [],
};
