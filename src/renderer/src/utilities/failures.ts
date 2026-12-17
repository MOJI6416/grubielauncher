import i18n from "@renderer/i18n";
import { classifyError, FailureContext, FailureInfo } from "@/shared/errors";
import { showErrorToast } from "./errorToast";
import type { ToastAction } from "./toast";

const BUFFER_LIMIT = 20;
const DEFAULT_MAX_AGE_MS = 15000;

export interface BufferedFailure {
  info: FailureInfo;
  consumed: boolean;
}

const buffer: BufferedFailure[] = [];

export function pushIpcFailure(info: FailureInfo): BufferedFailure | null {
  if (info.cause === "cancelled") return null;

  const entry: BufferedFailure = { info, consumed: false };
  buffer.unshift(entry);
  if (buffer.length > BUFFER_LIMIT) buffer.length = BUFFER_LIMIT;
  return entry;
}

export function isFailureHandled(entry: BufferedFailure | null): boolean {
  return !entry || entry.consumed;
}

export function consumeRecentFailure(options?: {
  channels?: string[];
  maxAgeMs?: number;
  status?: number;
}): FailureInfo | null {
  const maxAge = options?.maxAgeMs ?? DEFAULT_MAX_AGE_MS;
  const now = Date.now();
  const channels = options?.channels;
  if (!channels || channels.length === 0) return null;

  const entry = buffer.find((item) => {
    if (item.consumed) return false;
    if (now - item.info.time > maxAge) return false;
    if (options?.status !== undefined && item.info.status !== options.status) {
      return false;
    }
    return channels.some(
      (channel) =>
        item.info.channel === channel ||
        (channel.endsWith(":") && item.info.channel?.startsWith(channel)),
    );
  });

  if (!entry) return null;

  entry.consumed = true;
  return entry.info;
}

function targetLabel(info: FailureInfo) {
  if (info.side === "external" || info.side === "unknown") {
    return info.host || i18n.t("errors.service.unknown");
  }

  return i18n.t(`errors.service.${info.side}`);
}

export function describeFailure(info: FailureInfo) {
  const reason = i18n.t(`errors.cause.${info.cause}`, {
    target: targetLabel(info),
    status: info.status ?? "",
  });
  const hint = i18n.t(`errors.hint.${info.cause}`, { defaultValue: "" });

  const technical = [
    info.message,
    info.host ? `host: ${info.host}` : "",
    info.channel ? `channel: ${info.channel}` : "",
    info.url ? `url: ${info.url}` : "",
  ]
    .filter(Boolean)
    .join("\n");

  const text = [reason, hint, `${i18n.t("errors.code")}: ${info.code}`]
    .filter(Boolean)
    .join("\n");

  return { text, technical, reason, hint };
}

export function reportIpcFailure(
  title: string,
  channels?: string[],
  options?: { toastId?: string | number; includeNotFound?: boolean },
): boolean {
  const info = consumeRecentFailure({ channels });
  if (!info) return false;
  if (info.cause === "cancelled") return false;
  if (info.cause === "notFound" && !options?.includeNotFound) return false;

  const described = describeFailure(info);
  showErrorToast(title, {
    id: options?.toastId,
    description: described.reason,
    details: failureDetails(described, info),
    technical: described.technical,
  });
  return true;
}

function failureDetails(
  described: ReturnType<typeof describeFailure>,
  info: FailureInfo,
  extra: (string | undefined)[] = [],
) {
  return [...extra, described.hint, `${i18n.t("errors.code")}: ${info.code}`]
    .filter(Boolean)
    .join("\n");
}

function isRealError(error: unknown) {
  return error !== undefined && error !== null && error !== false;
}

export function showFailureToast(
  title: string,
  error?: unknown,
  options?: {
    channels?: string[];
    toastId?: string | number;
    context?: FailureContext;
    subject?: string;
    description?: string;
    details?: string;
    fallbackDescription?:
      | string
      | ((info: FailureInfo | null) => string | undefined);
    action?: ToastAction;
  },
): FailureInfo | null {
  const resolveFallback = (info: FailureInfo | null) =>
    typeof options?.fallbackDescription === "function"
      ? options.fallbackDescription(info)
      : options?.fallbackDescription;

  let info = isRealError(error)
    ? classifyError(error, options?.context ?? {})
    : consumeRecentFailure({ channels: options?.channels });

  if (info?.cause === "unknown" && options?.channels) {
    const buffered = consumeRecentFailure({ channels: options.channels });
    if (buffered) info = buffered;
  }

  if (info?.cause === "cancelled") return info;

  if (!info) {
    showErrorToast(title, {
      id: options?.toastId,
      subject: options?.subject,
      description: options?.description || resolveFallback(null),
      details: options?.details,
      action: options?.action,
    });
    return null;
  }

  const described = describeFailure(info);
  const fallback = info.cause === "unknown" ? resolveFallback(info) : undefined;
  const custom = options?.description || fallback;

  showErrorToast(title, {
    id: options?.toastId,
    subject: options?.subject,
    description: custom || described.reason,
    details: failureDetails(described, info, [
      options?.details,
      custom ? described.reason : undefined,
    ]),
    technical: described.technical,
    action: options?.action,
  });

  return info;
}
