import type { Socket } from "socket.io-client";

export type ConnectionSource = Pick<Socket, "on" | "off" | "connected">;

export type PeopleLinkState =
  | "online"
  | "connecting"
  | "elsewhere"
  | "signedOut";

const REFUSED_RETRY_MS = 15_000;
const REFUSED_RETRY_MAX_MS = 5 * 60_000;

export function refusedRetryDelay(attempt: number): number {
  return Math.min(
    REFUSED_RETRY_MAX_MS,
    REFUSED_RETRY_MS * 2 ** Math.max(0, attempt),
  );
}

export function isReplacedElsewhere(reason: string): boolean {
  return reason === "io server disconnect";
}

export function peopleLinkState(input: {
  hasSocket: boolean;
  isConnected: boolean;
  isReplaced?: boolean;
}): PeopleLinkState {
  if (!input.hasSocket) return "signedOut";
  if (input.isConnected) return "online";
  return input.isReplaced ? "elsewhere" : "connecting";
}

export function bindConnectionState(
  socket: ConnectionSource,
  onChange: (connected: boolean) => void,
): () => void {
  const handleConnect = () => onChange(true);
  const handleLost = () => onChange(false);

  socket.on("connect", handleConnect);
  socket.on("disconnect", handleLost);
  socket.on("connect_error", handleLost);

  onChange(socket.connected === true);

  return () => {
    socket.off("connect", handleConnect);
    socket.off("disconnect", handleLost);
    socket.off("connect_error", handleLost);
  };
}
