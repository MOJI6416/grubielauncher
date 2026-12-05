import type { IUser } from "./IUser";

export type ProgressTransferError =
  | "same_account"
  | "nothing_to_transfer"
  | "invalid_source"
  | "cooldown"
  | "failed";

export type ProgressTransferResult =
  | { ok: true; user: IUser; playTime: number; added: string[] }
  | { ok: false; error: ProgressTransferError; retryAt: string | null };
