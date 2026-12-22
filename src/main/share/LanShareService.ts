import {
  ActiveFriendShare,
  ResolvedFriendShareConnection,
  ShareCommandResult,
  ShareGuestRef,
  ShareHostPatch,
  ShareHostState,
  ShareLanCandidate,
  SharePeerInfo,
  ShareRemovedGuest,
  ShareStartRequest,
  ShareStartResponse,
  ShareState,
  ShareStateError,
  ShareVisibility,
} from "@/types/Share";
import { Backend } from "../services/Backend";
import { app } from "electron";
import { EventEmitter } from "events";
import {
  gameProcesses,
  gameRuntime,
  GameProcessCloseEvent,
  GameStdoutEvent,
} from "../utilities/runtime";
import { getSelectedAccessToken } from "../utilities/accounts";
import {
  ensureWorldKey,
  reduceStatsToAchievementStats,
} from "../utilities/worlds";
import { IVersionConf } from "@/types/IVersion";
import { IWorldStatistics } from "@/types/World";
import { normalizeWorldStatistics } from "@/shared/worldStatistics";
import { IGuestWorldStatsUpload } from "@/types/Achievements";
import {
  isValidGatewayUrl,
  isValidPublicShareHost,
  isValidShareSlug,
  isValidTicketShareHost,
  normalizeGatewayUrl,
  SHARE_RTC_FEATURE,
} from "./shareProtocol";
import { rtcEngine } from "./rtcEngine";
import { DirectHost } from "./directHost";
import { getDirectPolicy } from "./directPolicy";
import { advertiseDirect } from "./transportChoice";
import {
  applyAuthOkState,
  applyTunnelDisconnectedState,
  getReconnectDelay,
  resolveFriendShareConnection,
  shouldRenewGatewayToken,
  SHARE_HANDSHAKE_TIMEOUT_MS,
} from "./shareClientLogic";
import {
  createShareError,
  isUnrecoverableShareError,
  ShareServiceError,
  toShareStateError,
} from "./errors";
import { ShareStateStore } from "./ShareStateStore";
import { GuestRefusedEvent, LocalProxyManager } from "./LocalProxyManager";
import { TunnelClient } from "./TunnelClient";
import {
  applyHostPatch,
  decideAdmission,
  DEFAULT_HOST_CONTROLS,
  HostControlsStore,
  hostControlsRequest,
  isSameGuest,
} from "./hostControls";
import fs from "fs-extra";
import axios from "axios";
import { readUnverifiedJwtPayload } from "@/shared/jwtPayload";
import path from "path";
import net from "net";
import { listTcpConnections } from "../utilities/tcpConnections";
import { getDataRoot } from "../utilities/dataRoot";
import {
  getServerSettings,
  isServerRunning,
} from "../utilities/serverManager";
import { serverAdmins } from "../serverAdmin";

type ShareEvents = {
  stateChanged: (state: ShareState) => void;
  shareError: (error: ShareStateError) => void;
  peersChanged: (peers: SharePeerInfo[]) => void;
  guestRefused: (event: GuestRefusedEvent) => void;
};

const KICK_MESSAGE = "Хозяин убрал вас из этой игры. / The host removed you from this game.";

function hostKeyOf(candidate: ShareLanCandidate): string {
  return candidate.kind === "server"
    ? `server:${candidate.versionName}`
    : `world:${candidate.versionName}`;
}

function idleHostState(): ShareHostState {
  return { ...DEFAULT_HOST_CONTROLS, members: [], removed: [], apiSynced: null };
}

function isLegacyApiRejection(error: unknown): boolean {
  if (!axios.isAxiosError(error) || error.response?.status !== 400) return false;
  const message = (error.response?.data as { message?: unknown } | undefined)
    ?.message;
  const text = Array.isArray(message) ? message.join(" ") : String(message ?? "");
  return /should not exist/i.test(text);
}

function isMissingApiRoute(error: unknown): boolean {
  if (!axios.isAxiosError(error)) return false;
  const status = error.response?.status;
  return status === 404 || status === 400 || status === 405;
}

const LAN_PORT_PATTERNS = [
  /Local game hosted on port (\d{2,5})/i,
  /Started serving on (\d{2,5})/i,
  /Published LAN server on port (\d{2,5})/i,
  /open to LAN\. The port number is (\d{2,5})/i,
  /Multiplayer game is now hosted on port (\d{2,5})/i,
];

const LAN_PORT_QUICK_TEST = /port|serving/i;

const HEARTBEAT_MAX_CONSECUTIVE_FAILURES = 3;

export class LanShareService extends EventEmitter {
  private readonly stateStore = new ShareStateStore();
  private readonly proxyManager = new LocalProxyManager();
  private readonly tunnelClient = new TunnelClient(this.proxyManager, () =>
    advertiseDirect(getDirectPolicy()) ? [SHARE_RTC_FEATURE] : [],
  );
  private readonly directHost = new DirectHost(rtcEngine, this.proxyManager, {
    policy: getDirectPolicy,
    visibility: () => this.stateStore.getState().visibility,
    isSharing: () => !!this.stateStore.getState().sessionId,
    sendAnswer: (peerId, sdp) => this.tunnelClient.sendRtcAnswer(peerId, sdp),
    sendReject: (peerId, reason) =>
      this.tunnelClient.sendRtcReject(peerId, reason),
  });
  private readonly candidates = new Map<string, ShareLanCandidate>();
  private readonly hostStore = new HostControlsStore(() =>
    path.join(getDataRoot(), "share-hosts.json"),
  );
  private host: ShareHostState = idleHostState();
  private hostKey = "";

  private heartbeatTimer: NodeJS.Timeout | null = null;
  private reconnectTimer: NodeJS.Timeout | null = null;
  private probeTimer: NodeJS.Timeout | null = null;
  private guestStatsTimer: NodeJS.Timeout | null = null;
  private guestStatsDisconnectTimer: NodeJS.Timeout | null = null;
  private guestStatsUploadInFlight = false;
  private operationQueue: Promise<unknown> = Promise.resolve();

  private peers: SharePeerInfo[] = [];
  private activeGatewayUrl = "";
  private activeGatewayToken = "";
  private activeGatewayTokenExpMs = 0;
  private activeHostAccessToken = "";
  private activeVersionPath = "";
  private activeServerPath = "";
  private shareStartedAtMs = 0;
  private hasAuthenticatedOnce = false;
  private disposed = false;

  constructor() {
    super();

    this.stateStore.on("change", (state: ShareState) => {
      this.emit("stateChanged", state);
    });

    this.proxyManager.onPeersChanged((peers) => {
      this.peers = peers;
      this.emit("peersChanged", [...peers]);
      this.scheduleGuestStatsUpload();
    });
    this.proxyManager.onStreamClosed((event) => {
      this.recordStreamDiagnostic(event);
    });
    this.proxyManager.setAdmission((request, connected) =>
      decideAdmission(
        request,
        connected,
        this.host,
        this.stateStore.getState().visibility,
      ),
    );
    this.proxyManager.onGuestRefused((event) => {
      this.emit("guestRefused", event);
    });

    this.tunnelClient.on("connected", () => {
      const state = this.stateStore.getState();
      if (!state.sessionId) return;

      this.stateStore.patch({
        phase: "pending",
        isTunnelConnected: true,
      });
    });

    this.tunnelClient.on("authOk", (message) => {
      this.handleAuthOk(message).catch((error) => {
        this.handleShareError(
          toShareStateError(
            error,
            "tunnel_protocol_error",
            "Failed to handle AUTH_OK",
          ),
        );
      });
    });

    this.tunnelClient.on("disconnected", (reason) => {
      void this.handleTunnelDisconnected(reason);
    });

    this.tunnelClient.on("controlError", (message) => {
      const code =
        message.code === "UNAUTHORIZED"
          ? "tunnel_auth_failed"
          : message.code === "UNSUPPORTED_PROTOCOL_VERSION"
            ? "tunnel_version_unsupported"
            : // The gateway keeps a share with a tunnel that still answers, so
              // this is "somebody else is already hosting it", not a failure of
              // this launcher. Reconnecting is the right answer: the moment the
              // other tunnel goes quiet, this one takes over.
              message.code === "ALREADY_ACTIVE"
              ? "tunnel_already_active"
              : "tunnel_protocol_error";
      this.handleShareError(createShareError(code, message.message));
      if (
        code === "tunnel_auth_failed" ||
        code === "tunnel_version_unsupported"
      ) {
        void this.forceLocalStop("error");
      }
    });
    this.tunnelClient.on("streamClosed", (event) => {
      this.recordStreamDiagnostic(event);
    });

    this.tunnelClient.on("rtcOffer", (message) => {
      void this.directHost.handleOffer(message);
    });

    this.tunnelClient.on("protocolError", (error) => {
      this.handleShareError(
        toShareStateError(
          error,
          "tunnel_protocol_error",
          "Tunnel protocol error",
        ),
      );
    });

    gameRuntime.on("started", this.handleGameStarted);
    gameRuntime.on("stdout", this.handleGameStdout);
    gameRuntime.on("close", this.handleGameClose);

    this.probeTimer = setInterval(() => {
      void this.probeLanTargets();
    }, 5000);
  }

  public override on<K extends keyof ShareEvents>(
    eventName: K,
    listener: ShareEvents[K],
  ): this {
    return super.on(eventName, listener);
  }

  public override off<K extends keyof ShareEvents>(
    eventName: K,
    listener: ShareEvents[K],
  ): this {
    return super.off(eventName, listener);
  }

  public getState(): ShareState {
    return this.stateStore.getState();
  }

  public getPeers(): SharePeerInfo[] {
    return [...this.peers];
  }

  public async startShare(
    visibility: ShareVisibility,
  ): Promise<ShareCommandResult<ShareState>> {
    return this.runExclusive(async () => {
      const state = this.stateStore.getState();
      if (
        ["share_starting", "tunnel_connecting", "pending"].includes(state.phase)
      ) {
        return {
          ok: false,
          error: createShareError("share_busy", "Share is already starting"),
        };
      }

      if (["online", "reconnecting"].includes(state.phase)) {
        return {
          ok: false,
          error: createShareError(
            "share_already_running",
            "Share is already active",
          ),
        };
      }

      const candidate = this.getPreferredCandidate();
      if (!candidate) {
        const error = createShareError(
          "lan_not_found",
          "LAN world was not found",
        );
        this.stateStore.setError(error, "lan_not_found");
        this.emit("shareError", error);
        return { ok: false, error };
      }

      const isServer = candidate.kind === "server" && !!candidate.serverPath;
      if (isServer && !(await isServerRunning(candidate.serverPath || ""))) {
        this.candidates.delete(candidate.key);
        const error = createShareError(
          "server_not_running",
          "The server is not running",
        );
        this.stateStore.setError(error, "lan_not_found");
        this.emit("shareError", error);
        return { ok: false, error };
      }

      const processRecord = isServer ? null : gameProcesses.get(candidate.key);
      const hostAccessToken = isServer
        ? await getSelectedAccessToken()
        : processRecord?.accessToken;
      if (!hostAccessToken) {
        const error = createShareError(
          "not_authenticated",
          "Unable to resolve host account token",
        );
        this.stateStore.setError(error);
        this.emit("shareError", error);
        return { ok: false, error };
      }
      const hostVersionPath = isServer
        ? path.dirname(candidate.serverPath || "")
        : processRecord?.versionPath || "";

      const isReachable = await this.verifyLocalPort(candidate.localPort);
      if (!isReachable) {
        this.candidates.delete(candidate.key);
        const error = createShareError(
          "local_port_unreachable",
          "Detected LAN port is not reachable on 127.0.0.1",
        );
        this.stateStore.setError(error, "lan_not_found");
        this.emit("shareError", error);
        return { ok: false, error };
      }

      this.activeHostAccessToken = hostAccessToken;
      this.activeVersionPath = hostVersionPath;
      this.activeServerPath = isServer ? candidate.serverPath || "" : "";
      this.shareStartedAtMs = Date.now();
      this.proxyManager.setLocalPort(candidate.localPort);
      this.hasAuthenticatedOnce = false;
      await this.loadHostControls(candidate);
      this.host = { ...this.host, removed: [], apiSynced: null };

      this.stateStore.patch({
        phase: "share_starting",
        visibility,
        candidate,
        target: candidate,
        isTunnelConnected: false,
        isAuthenticated: false,
        isHeartbeatActive: false,
        isDegraded: false,
        reconnectAttempt: 0,
        lastError: undefined,
        lastStreamDiagnostic: undefined,
        host: this.host,
      });

      try {
        const backend = new Backend(hostAccessToken);
        const versionMeta = await this.readVersionMeta(hostVersionPath);

        const response = await this.requestShareStart(backend, {
          localPort: candidate.localPort,
          visibility,
          mcVersion: versionMeta.mcVersion || undefined,
          launcherVersion: app.getVersion(),
          versionShareCode: versionMeta.shareCode || undefined,
        }, candidate);

        if (
          !isValidShareSlug(response.slug) ||
          !isValidPublicShareHost(response.publicAddress)
        ) {
          throw new ShareServiceError(
            "invalid_response",
            "Share API returned invalid slug or public address",
          );
        }

        if (!isValidGatewayUrl(response.gatewayUrl)) {
          throw new ShareServiceError(
            "invalid_response",
            "Share API returned untrusted gateway url",
          );
        }

        this.activeGatewayUrl = response.gatewayUrl;
        this.activeGatewayToken = response.gatewayToken;
        this.activeGatewayTokenExpMs = this.decodeTokenExpiration(
          response.gatewayToken,
        );

        this.stateStore.patch({
          phase: "tunnel_connecting",
          sessionId: response.sessionId,
          slug: response.slug,
          publicAddress: response.publicAddress,
          visibility: response.visibility,
          heartbeatIntervalSec: response.heartbeatIntervalSec,
          joinTicketTtlSec: response.joinTicketTtlSec,
          isTunnelConnected: false,
          isAuthenticated: false,
          isHeartbeatActive: false,
        });

        await this.tunnelClient.connect({
          gatewayUrl: response.gatewayUrl,
          token: response.gatewayToken,
          sessionId: response.sessionId,
          slug: response.slug,
        });

        const handshakeError = await this.waitForHandshake();
        if (handshakeError) {
          await this.forceLocalStop("error");
          this.stateStore.setError(handshakeError, "error");
          this.emit("shareError", handshakeError);
          return { ok: false, error: handshakeError };
        }

        return {
          ok: true,
          data: this.stateStore.getState(),
        };
      } catch (error) {
        const shareError = toShareStateError(
          error,
          "unknown",
          "Failed to start share",
        );
        const phase =
          shareError.code === "active_share_exists" ? "conflict" : "error";
        this.stateStore.setError(shareError, phase);
        this.emit("shareError", shareError);
        return {
          ok: false,
          error: shareError,
        };
      }
    });
  }

  public async stopShare(): Promise<ShareCommandResult<ShareState>> {
    return this.runExclusive(async () => {
      const state = this.stateStore.getState();
      if (!state.sessionId) {
        return {
          ok: false,
          error: createShareError(
            "share_not_started",
            "Share session is not active",
          ),
        };
      }

      await this.uploadGuestStats();

      let stopError: ShareStateError | undefined;
      if (this.activeHostAccessToken) {
        try {
          const backend = new Backend(this.activeHostAccessToken);
          await backend.stopShare(state.sessionId);
        } catch (error) {
          stopError = toShareStateError(
            error,
            "unknown",
            "Failed to stop share on API",
          );
        }
      }

      await this.forceLocalStop(stopError ? "error" : "stopped", false);

      if (stopError) {
        this.handleShareError(stopError);
        return {
          ok: false,
          error: stopError,
          data: this.stateStore.getState(),
        };
      }

      return {
        ok: true,
        data: this.stateStore.getState(),
      };
    });
  }

  public async updateVisibility(
    visibility: ShareVisibility,
  ): Promise<ShareCommandResult<ShareState>> {
    return this.runExclusive(async () => {
      const state = this.stateStore.getState();
      if (!state.sessionId || !this.activeHostAccessToken) {
        return {
          ok: false,
          error: createShareError(
            "share_not_started",
            "Share session is not active",
          ),
        };
      }

      try {
        const backend = new Backend(this.activeHostAccessToken);
        await backend.updateShareVisibility(state.sessionId, visibility);

        this.stateStore.patch({
          visibility,
        });

        if (state.visibility === "public" && visibility !== "public") {
          this.proxyManager.closeUnverifiedStreams("guest_access_closed");
          this.enforceHostControls();
        }

        return {
          ok: true,
          data: this.stateStore.getState(),
        };
      } catch (error) {
        const shareError = toShareStateError(
          error,
          "unknown",
          "Failed to update share visibility",
        );
        this.handleShareError(shareError);
        return {
          ok: false,
          error: shareError,
        };
      }
    });
  }

  public async fetchActiveFriendShares(): Promise<
    ShareCommandResult<ActiveFriendShare[]>
  > {
    try {
      const backend = await this.getGuestBackend();
      if (!backend) {
        return {
          ok: false,
          error: createShareError(
            "not_authenticated",
            "User token is not available",
          ),
        };
      }

      const items = await backend.getActiveFriendShares();
      return {
        ok: true,
        data: items,
      };
    } catch (error) {
      return {
        ok: false,
        error: toShareStateError(
          error,
          "unknown",
          "Failed to fetch active friend shares",
        ),
      };
    }
  }

  public async requestJoinTicket(
    slug: string,
  ): Promise<ShareCommandResult<ResolvedFriendShareConnection>> {
    try {
      if (!isValidShareSlug(slug)) {
        return {
          ok: false,
          error: createShareError("invalid_response", "Share slug is invalid"),
        };
      }

      const backend = await this.getGuestBackend();
      if (!backend) {
        return {
          ok: false,
          error: createShareError(
            "not_authenticated",
            "User token is not available",
          ),
        };
      }

      const response = await backend.createJoinTicket(slug);
      if (!isValidTicketShareHost(response.connectHost)) {
        throw new ShareServiceError(
          "invalid_response",
          "Join ticket connectHost has invalid format",
        );
      }

      return {
        ok: true,
        data: {
          slug,
          sessionId: response.sessionId,
          visibility: "friends",
          connectHost: response.connectHost,
          source: "join_ticket",
          expiresInSec: response.expiresInSec,
        },
      };
    } catch (error) {
      return {
        ok: false,
        error: toShareStateError(
          error,
          "unknown",
          "Failed to request join ticket",
        ),
      };
    }
  }

  public async connectToFriendShare(
    slug: string,
  ): Promise<ShareCommandResult<ResolvedFriendShareConnection>> {
    try {
      if (!isValidShareSlug(slug)) {
        return {
          ok: false,
          error: createShareError("invalid_response", "Share slug is invalid"),
        };
      }

      const backend = await this.getGuestBackend();
      if (!backend) {
        return {
          ok: false,
          error: createShareError(
            "not_authenticated",
            "User token is not available",
          ),
        };
      }

      const activeShares = await backend.getActiveFriendShares();
      const activeShare = activeShares.find((item) => item.slug === slug);
      if (!activeShare) {
        return {
          ok: false,
          error: createShareError(
            "join_share_not_found",
            "Active share session was not found",
            404,
          ),
        };
      }

      if (activeShare.visibility === "public") {
        const connection = resolveFriendShareConnection(activeShare);
        if (!connection || !isValidPublicShareHost(connection.connectHost)) {
          return {
            ok: false,
            error: createShareError(
              "invalid_response",
              "Public share address has invalid format",
            ),
          };
        }

        return {
          ok: true,
          data: connection,
        };
      }

      try {
        const response = await backend.createJoinTicket(slug);
        if (!isValidTicketShareHost(response.connectHost)) {
          throw new ShareServiceError(
            "invalid_response",
            "Join ticket connectHost has invalid format",
          );
        }

        return {
          ok: true,
          data: resolveFriendShareConnection(activeShare, response) || {
            slug,
            sessionId: response.sessionId,
            visibility: "friends",
            connectHost: response.connectHost,
            source: "join_ticket",
            expiresInSec: response.expiresInSec,
          },
        };
      } catch (error) {
        const shareError = toShareStateError(
          error,
          "unknown",
          "Failed to connect to friend share",
        );
        if (shareError.code === "use_public_address") {
          const connection = resolveFriendShareConnection(
            activeShare,
            undefined,
            shareError.code,
          );
          if (!connection || !isValidPublicShareHost(connection.connectHost)) {
            return {
              ok: false,
              error: createShareError(
                "invalid_response",
                "Public share address has invalid format",
              ),
            };
          }

          return {
            ok: true,
            data: connection,
          };
        }

        return {
          ok: false,
          error: shareError,
        };
      }
    } catch (error) {
      return {
        ok: false,
        error: toShareStateError(
          error,
          "unknown",
          "Failed to connect to friend share",
        ),
      };
    }
  }

  public async dispose(): Promise<void> {
    if (this.disposed) return;
    this.disposed = true;

    gameRuntime.off("started", this.handleGameStarted);
    gameRuntime.off("stdout", this.handleGameStdout);
    gameRuntime.off("close", this.handleGameClose);

    this.stopHeartbeat();
    this.clearReconnectTimer();

    if (this.probeTimer) {
      clearInterval(this.probeTimer);
      this.probeTimer = null;
    }

    const state = this.stateStore.getState();
    if (state.sessionId && this.activeHostAccessToken) {
      await this.uploadGuestStats();
      try {
        const backend = new Backend(this.activeHostAccessToken);
        await backend.stopShare(state.sessionId);
      } catch {}
    }

    await this.tunnelClient.disconnect("app_shutdown", true);
    this.directHost.closeAll("app_shutdown");
    this.proxyManager.dispose("app_shutdown");
  }

  private readonly handleGameStarted = () => {
    const state = this.stateStore.getState();
    if (state.sessionId) return;

    if (!this.getPreferredCandidate()) {
      this.stateStore.patch({
        phase: "lan_not_found",
      });
    }
  };

  private readonly handleGameStdout = (event: GameStdoutEvent) => {
    this.detectLanCandidate(event).catch(() => {});
  };

  private readonly handleGameClose = (event: GameProcessCloseEvent) => {
    this.candidates.delete(event.key);

    const target = this.stateStore.getState().target;
    if (target?.key === event.key) {
      void (async () => {
        await this.uploadGuestStats().catch(() => undefined);
        await this.forceLocalStop(
          gameProcesses.size > 0 ? "lan_not_found" : "idle",
        );
      })();
      return;
    }

    this.refreshPassiveState();
  };

  private async detectLanCandidate(event: GameStdoutEvent): Promise<void> {
    const port = this.extractLanPort(event.message);
    if (!port) return;

    const isReachable = await this.verifyLocalPort(port);
    if (!isReachable) return;

    const gamePid = gameProcesses.get(event.key)?.process.pid;
    if (gamePid && !(await this.verifyPortOwnedByProcess(port, gamePid))) {
      return;
    }

    const existing = this.candidates.get(event.key);
    const nextCandidate: ShareLanCandidate = {
      key: event.key,
      versionName: event.versionName,
      instance: event.instance,
      localPort: port,
      detectedAt: new Date().toISOString(),
      isReachable: true,
    };

    this.candidates.set(event.key, nextCandidate);

    const state = this.stateStore.getState();
    if (
      state.target?.key === event.key &&
      existing &&
      existing.localPort !== port
    ) {
      await this.stopShare();
      this.stateStore.patch({
        candidate: nextCandidate,
        phase: "lan_ready",
      });
      return;
    }

    if (!state.sessionId) {
      this.proxyManager.setLocalPort(nextCandidate.localPort);
      this.stateStore.patch({
        candidate: nextCandidate,
        phase: "lan_ready",
      });
      void this.publishIdleHost(nextCandidate);
      return;
    }

    if (state.target?.key === event.key) {
      this.stateStore.patch({
        candidate: nextCandidate,
        target: nextCandidate,
      });
      this.proxyManager.setLocalPort(nextCandidate.localPort);
    }
  }

  private async handleAuthOk(message: {
    connectionId: string;
    sessionId: string;
    slug: string;
  }): Promise<void> {
    const state = this.stateStore.getState();
    if (
      !state.sessionId ||
      state.sessionId !== message.sessionId ||
      state.slug !== message.slug
    ) {
      throw new ShareServiceError(
        "tunnel_protocol_error",
        "AUTH_OK does not match local share session",
      );
    }

    this.hasAuthenticatedOnce = true;

    this.stateStore.setState(applyAuthOkState(this.stateStore.getState()));

    await this.startHeartbeat();
  }

  private waitForHandshake(
    timeoutMs = SHARE_HANDSHAKE_TIMEOUT_MS,
  ): Promise<ShareStateError | null> {
    if (this.stateStore.getState().isAuthenticated) return Promise.resolve(null);

    return new Promise((resolve) => {
      let settled = false;

      const finish = (error: ShareStateError | null) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        this.tunnelClient.off("authOk", onAuthOk);
        this.tunnelClient.off("disconnected", onDisconnected);
        this.tunnelClient.off("controlError", onControlError);
        this.tunnelClient.off("protocolError", onProtocolError);
        resolve(error);
      };

      const onAuthOk = () => finish(null);

      const onDisconnected = (reason: string) =>
        finish(
          createShareError(
            "tunnel_disconnected",
            `Tunnel disconnected before AUTH_OK: ${reason}`,
          ),
        );

      const onControlError = (message: { code: string; message: string }) =>
        finish(
          createShareError(
            message.code === "UNAUTHORIZED"
              ? "tunnel_auth_failed"
              : message.code === "UNSUPPORTED_PROTOCOL_VERSION"
                ? "tunnel_version_unsupported"
                : message.code === "ALREADY_ACTIVE"
                  ? "tunnel_already_active"
                  : "tunnel_protocol_error",
            message.message,
          ),
        );

      const onProtocolError = (error: Error) =>
        finish(
          toShareStateError(
            error,
            "tunnel_protocol_error",
            "Tunnel protocol error",
          ),
        );

      const timer = setTimeout(
        () =>
          finish(
            createShareError(
              "tunnel_handshake_timeout",
              "Gateway did not confirm the tunnel in time",
            ),
          ),
        timeoutMs,
      );

      this.tunnelClient.on("authOk", onAuthOk);
      this.tunnelClient.on("disconnected", onDisconnected);
      this.tunnelClient.on("controlError", onControlError);
      this.tunnelClient.on("protocolError", onProtocolError);
    });
  }

  private async handleTunnelDisconnected(reason: string): Promise<void> {
    const state = this.stateStore.getState();
    if (!state.sessionId || this.disposed) return;

    this.stopHeartbeat();

    this.stateStore.setState(
      applyTunnelDisconnectedState(
        this.stateStore.getState(),
        reason,
        this.hasAuthenticatedOnce,
      ),
    );

    this.scheduleReconnect();
  }

  private async startHeartbeat(): Promise<void> {
    this.stopHeartbeat();

    const state = this.stateStore.getState();
    if (!state.sessionId || !this.activeHostAccessToken) return;

    const intervalMs = Math.max(
      (state.heartbeatIntervalSec || 10) * 1000,
      1000,
    );
    const backend = new Backend(this.activeHostAccessToken);
    let consecutiveFailures = 0;

    const beat = async () => {
      try {
        const response = await backend.heartbeatShare(state.sessionId || "");
        consecutiveFailures = 0;

        const current = this.stateStore.getState();
        this.stateStore.patch({
          isHeartbeatActive: true,
          lastHeartbeatAt: new Date().toISOString(),
          ...(current.phase === "error" &&
          current.isTunnelConnected &&
          current.isAuthenticated &&
          this.tunnelClient.isWritable()
            ? { phase: "online" as const, lastError: undefined }
            : {}),
        });

        if (response?.restored) {
          await this.tunnelClient.disconnect("live_session_restored", true);
          void this.handleTunnelDisconnected("live_session_restored");
          return;
        }

        if (
          this.activeGatewayTokenExpMs > 0 &&
          shouldRenewGatewayToken(this.activeGatewayTokenExpMs)
        ) {
          await this.ensureFreshGatewayToken(state.sessionId || "").catch(
            () => undefined,
          );
        }
      } catch (error) {
        consecutiveFailures += 1;
        if (consecutiveFailures < HEARTBEAT_MAX_CONSECUTIVE_FAILURES) {
          this.stateStore.patch({ isHeartbeatActive: false });
          return;
        }

        const shareError = toShareStateError(
          error,
          "unknown",
          "Share heartbeat failed",
        );
        this.handleShareError(shareError);
      }
    };

    await beat();

    this.heartbeatTimer = setInterval(() => {
      void beat();
    }, intervalMs);

    this.startGuestStatsTimer();
  }

  private stopHeartbeat(): void {
    this.stopGuestStatsTimer();

    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }

    const state = this.stateStore.getState();
    if (state.isHeartbeatActive) {
      this.stateStore.patch({
        isHeartbeatActive: false,
      });
    }
  }

  private scheduleReconnect(): void {
    this.clearReconnectTimer();

    const state = this.stateStore.getState();
    if (
      !state.sessionId ||
      !state.slug ||
      !this.activeGatewayUrl ||
      !this.activeGatewayToken
    ) {
      return;
    }

    const nextAttempt = state.reconnectAttempt + 1;
    const delay = getReconnectDelay(nextAttempt);
    const sessionId = state.sessionId;
    const slug = state.slug;

    this.stateStore.patch({
      reconnectAttempt: nextAttempt,
    });

    this.reconnectTimer = setTimeout(() => {
      void (async () => {
        try {
          await this.ensureFreshGatewayToken(sessionId || "");
          await this.tunnelClient.connect({
            gatewayUrl: this.activeGatewayUrl,
            token: this.activeGatewayToken,
            sessionId: sessionId || "",
            slug: slug || "",
          });
        } catch (error) {
          const shareError = toShareStateError(
            error,
            "tunnel_auth_failed",
            "Failed to renew tunnel connection",
          );
          this.handleShareError(shareError);

          if (isUnrecoverableShareError(shareError)) {
            await this.forceLocalStop("error");
            return;
          }

          if (!this.disposed && this.stateStore.getState().sessionId) {
            this.scheduleReconnect();
          }
        }
      })();
    }, delay);
  }

  private async ensureFreshGatewayToken(sessionId: string): Promise<void> {
    if (!sessionId || !this.activeHostAccessToken) {
      throw new ShareServiceError(
        "not_authenticated",
        "Host account token is not available",
      );
    }

    const backend = new Backend(this.activeHostAccessToken);
    const response = await backend.renewShareGatewayToken(sessionId);

    if (!response.gatewayToken || !isValidGatewayUrl(response.gatewayUrl)) {
      throw new ShareServiceError(
        "invalid_response",
        "Share API returned invalid gateway token response",
      );
    }

    this.activeGatewayUrl = normalizeGatewayUrl(response.gatewayUrl);
    this.activeGatewayToken = response.gatewayToken;
    this.activeGatewayTokenExpMs = this.decodeTokenExpiration(
      response.gatewayToken,
    );

    if (!this.activeGatewayTokenExpMs) {
      throw new ShareServiceError(
        "invalid_response",
        "Share API returned gateway token without expiration",
      );
    }
  }

  private clearReconnectTimer(): void {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  private async probeLanTargets(): Promise<void> {
    if (this.disposed) return;

    for (const candidate of [...this.candidates.values()]) {
      if (candidate.kind !== "server" || !candidate.serverPath) continue;
      if (await isServerRunning(candidate.serverPath)) continue;
      if (this.stateStore.getState().target?.key === candidate.key) continue;
      this.candidates.delete(candidate.key);
    }

    const state = this.stateStore.getState();
    const target = state.target;
    if (!target) {
      this.refreshPassiveState();
      return;
    }

    const isTargetAlive =
      target.kind === "server" && target.serverPath
        ? await isServerRunning(target.serverPath)
        : gameProcesses.has(target.key);
    if (!isTargetAlive) {
      this.candidates.delete(target.key);
      if (state.sessionId) {
        await this.forceLocalStop(
          gameProcesses.size > 0 ? "lan_not_found" : "idle",
        );
      } else {
        this.candidates.delete(target.key);
        this.refreshPassiveState();
      }
      return;
    }

    const reachable = await this.verifyLocalPort(target.localPort);
    if (reachable) return;

    this.candidates.delete(target.key);

    if (state.sessionId) {
      await this.stopShare();
      this.stateStore.patch({
        phase: "lan_not_found",
      });
      return;
    }

    this.refreshPassiveState();
  }

  private refreshPassiveState(): void {
    const state = this.stateStore.getState();
    if (state.sessionId) return;

    const candidate = this.getPreferredCandidate();
    if (candidate) {
      const nextPhase =
        state.phase === "stopped" && state.target?.key === candidate.key
          ? "stopped"
          : "lan_ready";

      this.stateStore.patch({
        phase: nextPhase,
        candidate,
        target: candidate,
      });
      if (state.target?.key !== candidate.key) {
        void this.publishIdleHost(candidate);
      }
      return;
    }

    this.stateStore.patch({
      phase: gameProcesses.size > 0 ? "lan_not_found" : "idle",
      candidate: null,
      target: null,
    });
  }

  private async forceLocalStop(
    phase: ShareState["phase"],
    notifyBackend = true,
  ): Promise<void> {
    const sessionId = this.stateStore.getState().sessionId;
    const hostAccessToken = this.activeHostAccessToken;

    this.stopHeartbeat();
    this.clearReconnectTimer();
    await this.tunnelClient.disconnect("share_stopped", true);
    this.directHost.closeAll("share_stopped");
    this.proxyManager.dispose("share_stopped");
    this.activeGatewayToken = "";
    this.activeGatewayUrl = "";
    this.activeGatewayTokenExpMs = 0;
    this.activeHostAccessToken = "";
    this.activeVersionPath = "";
    this.activeServerPath = "";
    this.shareStartedAtMs = 0;
    this.hasAuthenticatedOnce = false;
    this.host = { ...this.host, removed: [], apiSynced: null };

    const candidate = this.getPreferredCandidate();

    this.stateStore.reset({
      phase,
      candidate,
      target: candidate,
      host: candidate && hostKeyOf(candidate) === this.hostKey
        ? this.host
        : undefined,
    });
    if (candidate && hostKeyOf(candidate) !== this.hostKey) {
      void this.publishIdleHost(candidate);
    }

    if (notifyBackend && sessionId && hostAccessToken) {
      try {
        const backend = new Backend(hostAccessToken);
        await backend.stopShare(sessionId);
      } catch {}
    }
  }

  private handleShareError(error: ShareStateError): void {
    const state = this.stateStore.getState();
    const phase = state.phase === "reconnecting" ? "reconnecting" : "error";
    this.stateStore.setError(error, phase);
    this.emit("shareError", error);
  }

  private recordStreamDiagnostic(event: {
    streamId: number;
    reason: string;
    source: "local_proxy" | "gateway";
    at: string;
  }): void {
    this.stateStore.patch({
      lastStreamDiagnostic: event,
    });
  }

  private getPreferredCandidate(): ShareLanCandidate | null {
    const candidates = [...this.candidates.values()];
    if (candidates.length === 0) return null;

    candidates.sort((a, b) => {
      return (
        new Date(b.detectedAt).getTime() - new Date(a.detectedAt).getTime()
      );
    });

    return candidates[0];
  }

  private async getGuestBackend(): Promise<Backend | null> {
    const token = await getSelectedAccessToken();
    if (!token) return null;
    return new Backend(token);
  }

  private extractLanPort(message: string): number | null {
    if (!LAN_PORT_QUICK_TEST.test(message)) return null;

    for (const pattern of LAN_PORT_PATTERNS) {
      const match = message.match(pattern);
      if (!match?.[1]) continue;

      const port = Number(match[1]);
      if (port > 0 && port <= 65535) {
        return port;
      }
    }

    return null;
  }

  private verifyLocalPort(port: number): Promise<boolean> {
    return new Promise((resolve) => {
      const socket = net.createConnection({
        host: "127.0.0.1",
        port,
      });

      const finish = (result: boolean) => {
        try {
          socket.destroy();
        } catch {}
        resolve(result);
      };

      socket.setTimeout(1000);
      socket.once("connect", () => finish(true));
      socket.once("timeout", () => finish(false));
      socket.once("error", () => finish(false));
    });
  }

  private async verifyPortOwnedByProcess(
    port: number,
    pid: number,
  ): Promise<boolean> {
    const owners = new Set<number>();

    try {
      const connections = await listTcpConnections();

      for (const connection of connections) {
        if (connection.localPort !== port) continue;
        if (connection.state && !connection.state.includes("LISTEN")) continue;
        if (connection.pid) owners.add(connection.pid);
      }
    } catch {
      return true;
    }

    return owners.size === 0 ? true : owners.has(pid);
  }

  private decodeTokenExpiration(token: string): number {
    try {
      const decoded = readUnverifiedJwtPayload<{ exp?: number }>(token);
      if (!decoded?.exp) return 0;
      return decoded.exp * 1000;
    } catch {
      return 0;
    }
  }

  private async readVersionMeta(versionPath: string): Promise<{
    mcVersion: string | null;
    shareCode: string | null;
  }> {
    try {
      const versionJsonPath = path.join(versionPath, "version.json");
      if (!(await fs.pathExists(versionJsonPath)))
        return { mcVersion: null, shareCode: null };

      const versionConf = (await fs.readJSON(
        versionJsonPath,
        "utf-8",
      )) as IVersionConf;
      return {
        mcVersion: versionConf.version.id || null,
        shareCode: versionConf.shareCode || null,
      };
    } catch {
      return { mcVersion: null, shareCode: null };
    }
  }

  private startGuestStatsTimer(): void {
    this.stopGuestStatsTimer();
    this.guestStatsTimer = setInterval(() => {
      void this.uploadGuestStats();
    }, 180000);
  }

  private stopGuestStatsTimer(): void {
    if (this.guestStatsTimer) {
      clearInterval(this.guestStatsTimer);
      this.guestStatsTimer = null;
    }
    if (this.guestStatsDisconnectTimer) {
      clearTimeout(this.guestStatsDisconnectTimer);
      this.guestStatsDisconnectTimer = null;
    }
  }

  private scheduleGuestStatsUpload(): void {
    if (this.guestStatsDisconnectTimer) return;
    if (!this.stateStore.getState().sessionId) return;

    this.guestStatsDisconnectTimer = setTimeout(() => {
      this.guestStatsDisconnectTimer = null;
      void this.uploadGuestStats();
    }, 5000);
  }

  private getHostUuidSet(token: string): Set<string> {
    const uuids = new Set<string>();
    try {
      const decoded = readUnverifiedJwtPayload<{
        uuid?: string;
        auth?: { uuid?: string };
      }>(token);
      for (const uuid of [decoded?.uuid, decoded?.auth?.uuid]) {
        if (uuid) uuids.add(uuid.replace(/-/g, "").toLowerCase());
      }
    } catch {}
    return uuids;
  }

  private async collectWorldGuestStats(
    worldPath: string,
    hostUuids: Set<string>,
  ): Promise<IGuestWorldStatsUpload["players"]> {
    const players: IGuestWorldStatsUpload["players"] = [];
    const statsDirs = [
      path.join(worldPath, "stats"),
      path.join(worldPath, "players", "stats"),
    ];

    for (const statsDir of statsDirs) {
      let files: string[] = [];
      try {
        files = await fs.readdir(statsDir);
      } catch {
        continue;
      }

      for (const file of files) {
        if (!file.toLowerCase().endsWith(".json")) continue;

        const uuid = file.slice(0, -5);
        if (hostUuids.has(uuid.replace(/-/g, "").toLowerCase())) continue;

        const filePath = path.join(statsDir, file);
        const fileStat = await fs.stat(filePath).catch(() => null);
        if (!fileStat?.isFile()) continue;
        if (fileStat.mtimeMs < this.shareStartedAtMs) continue;

        let data: IWorldStatistics | null = null;
        try {
          data = normalizeWorldStatistics(await fs.readJSON(filePath));
        } catch {
          continue;
        }
        if (!data) continue;

        players.push({ uuid, stats: reduceStatsToAchievementStats(data) });
      }
    }

    return players;
  }

  private async uploadGuestStats(): Promise<void> {
    if (this.guestStatsUploadInFlight) return;

    const versionPath = this.activeVersionPath;
    const token = this.activeHostAccessToken;
    const sessionId = this.stateStore.getState().sessionId;
    if (!versionPath || !token || !sessionId) return;

    this.guestStatsUploadInFlight = true;
    try {
      const worldPaths = await this.resolveStatsWorlds(versionPath);
      const hostUuids = this.getHostUuidSet(token);
      const worlds: IGuestWorldStatsUpload[] = [];

      for (const worldPath of worldPaths) {
        const players = await this.collectWorldGuestStats(worldPath, hostUuids);
        if (players.length === 0) continue;

        const worldKey = await ensureWorldKey(worldPath);
        if (!worldKey) continue;

        worlds.push({ worldKey, players });
      }

      if (worlds.length === 0) return;

      const backend = new Backend(token);
      await backend.uploadGuestStats(sessionId, { worlds });
    } catch {
    } finally {
      this.guestStatsUploadInFlight = false;
    }
  }

  private async resolveStatsWorlds(versionPath: string): Promise<string[]> {
    if (this.activeServerPath) {
      const properties = await fs
        .readFile(path.join(this.activeServerPath, "server.properties"), "utf8")
        .catch(() => "");
      const levelName =
        /^level-name=(.+)$/m.exec(properties)?.[1]?.trim() || "world";
      const worldPath = path.resolve(this.activeServerPath, levelName);
      return worldPath.startsWith(path.resolve(this.activeServerPath))
        ? [worldPath]
        : [];
    }

    const savesPath = path.join(versionPath, "saves");
    if (!(await fs.pathExists(savesPath))) return [];
    const entries = await fs.readdir(savesPath).catch(() => [] as string[]);
    return entries.map((entry) => path.join(savesPath, entry));
  }

  public async registerServerTarget(
    serverPath: string,
  ): Promise<ShareCommandResult<ShareState>> {
    return this.runExclusive(async () => {
      const resolved = path.resolve(serverPath);
      if (!(await isServerRunning(resolved))) {
        return {
          ok: false,
          error: createShareError(
            "server_not_running",
            "The server is not running",
          ),
        };
      }

      const settings = await getServerSettings(
        path.join(resolved, "server.properties"),
      ).catch(() => null);
      const localPort = settings?.serverPort || 25565;
      if (!(await this.verifyLocalPort(localPort))) {
        return {
          ok: false,
          error: createShareError(
            "local_port_unreachable",
            "The server port is not reachable on 127.0.0.1",
          ),
        };
      }

      const candidate: ShareLanCandidate = {
        key: `server:${resolved}`,
        kind: "server",
        serverPath: resolved,
        versionName: path.basename(path.dirname(resolved)),
        instance: 0,
        localPort,
        detectedAt: new Date().toISOString(),
        isReachable: true,
      };
      this.candidates.set(candidate.key, candidate);

      const state = this.stateStore.getState();
      if (!state.sessionId) {
        this.proxyManager.setLocalPort(localPort);
        this.stateStore.patch({
          phase: "lan_ready",
          candidate,
          target: candidate,
          lastError: undefined,
        });
        await this.publishIdleHost(candidate);
      }

      return { ok: true, data: this.stateStore.getState() };
    });
  }

  public async updateHostControls(
    patch: ShareHostPatch,
  ): Promise<ShareCommandResult<ShareState>> {
    return this.runExclusive(async () => {
      const state = this.stateStore.getState();
      const target = state.target ?? this.getPreferredCandidate();
      if (!target) {
        return {
          ok: false,
          error: createShareError("lan_not_found", "Nothing to share yet"),
        };
      }

      if (hostKeyOf(target) !== this.hostKey) {
        await this.loadHostControls(target);
      }

      const controls = applyHostPatch(this.host, patch);
      this.host = { ...this.host, ...controls };
      await this.hostStore.set(this.hostKey, controls);
      this.stateStore.patch({ host: this.host });

      if (state.sessionId) {
        await this.syncHostControls();
        this.enforceHostControls();
      }

      return { ok: true, data: this.stateStore.getState() };
    });
  }

  public async kickGuest(
    guest: ShareGuestRef & { nickname?: string },
  ): Promise<ShareCommandResult<ShareState>> {
    return this.runExclusive(async () => {
      const state = this.stateStore.getState();
      if (!state.sessionId) {
        return {
          ok: false,
          error: createShareError(
            "share_not_started",
            "Share session is not active",
          ),
        };
      }
      if (!guest.userId && !guest.username) {
        return {
          ok: false,
          error: createShareError("unknown", "Guest is not identified"),
        };
      }

      const entry: ShareRemovedGuest = {
        userId: guest.userId?.toLowerCase(),
        username: guest.username,
        nickname: guest.nickname || guest.username || "",
      };
      if (!this.host.removed.some((removed) => isSameGuest(removed, entry))) {
        this.host = { ...this.host, removed: [...this.host.removed, entry] };
      }
      this.stateStore.patch({ host: this.host });

      await this.syncHostControls();

      if (this.activeServerPath && guest.username) {
        await serverAdmins
          .kick(this.activeServerPath, guest.username, KICK_MESSAGE)
          .catch(() => false);
        await new Promise((resolve) => setTimeout(resolve, 300));
      }
      this.proxyManager.closeGuestStreams(entry, "kicked_by_host");

      return { ok: true, data: this.stateStore.getState() };
    });
  }

  public async restoreGuest(
    guest: ShareGuestRef,
  ): Promise<ShareCommandResult<ShareState>> {
    return this.runExclusive(async () => {
      const removed = this.host.removed.filter(
        (entry) => !isSameGuest(entry, guest),
      );
      if (removed.length === this.host.removed.length) {
        return { ok: true, data: this.stateStore.getState() };
      }

      this.host = { ...this.host, removed };
      this.stateStore.patch({ host: this.host });
      if (this.stateStore.getState().sessionId) await this.syncHostControls();
      return { ok: true, data: this.stateStore.getState() };
    });
  }

  private async loadHostControls(candidate: ShareLanCandidate): Promise<void> {
    const key = hostKeyOf(candidate);
    const controls = await this.hostStore.get(key);
    const sameTarget = key === this.hostKey;
    this.hostKey = key;
    this.host = {
      ...controls,
      removed: sameTarget ? this.host.removed : [],
      apiSynced: sameTarget ? this.host.apiSynced : null,
    };
  }

  private async publishIdleHost(candidate: ShareLanCandidate): Promise<void> {
    if (this.stateStore.getState().sessionId) return;
    await this.loadHostControls(candidate);
    const state = this.stateStore.getState();
    if (state.sessionId || state.target?.key !== candidate.key) return;
    this.stateStore.patch({ host: this.host });
  }

  private async requestShareStart(
    backend: Backend,
    payload: ShareStartRequest,
    candidate: ShareLanCandidate,
  ): Promise<ShareStartResponse> {
    const controls = hostControlsRequest(this.host);
    try {
      const response = await backend.startShare({
        ...payload,
        kind: candidate.kind === "server" ? "server" : "world",
        title: candidate.versionName.slice(0, 64) || undefined,
        inviteOnly: controls.inviteOnly,
        memberUserIds: controls.memberUserIds,
        maxGuests: controls.maxGuests,
      });
      this.host = { ...this.host, apiSynced: !!response.host };
      this.stateStore.patch({ host: this.host });
      return response;
    } catch (error) {
      if (!isLegacyApiRejection(error)) throw error;
      const response = await backend.startShare(payload);
      this.host = { ...this.host, apiSynced: false };
      this.stateStore.patch({ host: this.host });
      return response;
    }
  }

  private async syncHostControls(): Promise<void> {
    const sessionId = this.stateStore.getState().sessionId;
    if (!sessionId || !this.activeHostAccessToken) return;

    try {
      const backend = new Backend(this.activeHostAccessToken);
      await backend.updateShareHostControls(
        sessionId,
        hostControlsRequest(this.host),
      );
      this.host = { ...this.host, apiSynced: true };
    } catch (error) {
      this.host = { ...this.host, apiSynced: false };
      if (!isMissingApiRoute(error)) {
        console.warn("[share:host] host controls sync failed:", error);
      }
    }
    this.stateStore.patch({ host: this.host });
  }

  private enforceHostControls(): void {
    const visibility = this.stateStore.getState().visibility;
    for (const guest of this.proxyManager.connectedGuests()) {
      const refusal = decideAdmission(
        { ...guest, statusPing: false },
        this.proxyManager
          .connectedGuests()
          .filter((other) => !isSameGuest(other, guest)),
        { ...this.host, maxGuests: 0 },
        visibility,
      );
      if (refusal) this.proxyManager.closeGuestStreams(guest, `guest_${refusal}`);
    }
  }

  private runExclusive<T>(operation: () => Promise<T>): Promise<T> {
    const next = this.operationQueue.then(operation, operation);
    this.operationQueue = next.then(
      () => undefined,
      () => undefined,
    );
    return next;
  }
}
