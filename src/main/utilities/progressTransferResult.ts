import type {
  ProgressTransferError,
  ProgressTransferResult,
} from "@/types/ProgressTransfer";

const KNOWN_ERRORS = new Set<ProgressTransferError>([
  "same_account",
  "nothing_to_transfer",
  "invalid_source",
  "cooldown",
]);

export function toProgressTransferFailure(
  error: unknown,
): Extract<ProgressTransferResult, { ok: false }> {
  const data = (error as { response?: { data?: unknown } } | null)?.response
    ?.data as { message?: unknown; retryAt?: unknown } | undefined;

  const message = data?.message;
  const known = KNOWN_ERRORS.has(message as ProgressTransferError)
    ? (message as ProgressTransferError)
    : "failed";

  return {
    ok: false,
    error: known,
    retryAt:
      known === "cooldown" && typeof data?.retryAt === "string"
        ? data.retryAt
        : null,
  };
}
