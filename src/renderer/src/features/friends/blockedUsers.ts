import { atom, getDefaultStore } from "jotai";
import type { IUser } from "@/types/IUser";
import i18n from "@renderer/i18n";
import { friendSocketAtom } from "@renderer/stores/atoms";
import { toast } from "@renderer/utilities/toast";

export interface BlockedUser {
  user: IUser;
  blockedAt: string | null;
}

export interface BlockTarget {
  id: string;
  nickname: string;
}

export type BlockAction = "block" | "unblock";

export const BLOCK_ANSWER_TIMEOUT_MS = 15_000;

export const blockedUsersAtom = atom<BlockedUser[] | null>(null);

export const blockedIdsAtom = atom<ReadonlySet<string>>(
  (get) =>
    new Set((get(blockedUsersAtom) ?? []).map((entry) => entry.user._id)),
);

export const canBlockAtom = atom((get) => get(blockedUsersAtom) !== null);

export const blockTargetAtom = atom<BlockTarget | null>(null);

export const pendingBlocksAtom = atom<Record<string, BlockAction>>({});

const waiting = new Map<
  string,
  BlockTarget & { action: BlockAction; timer: ReturnType<typeof setTimeout> }
>();

export function normalizeBlockedUsers(payload: unknown): BlockedUser[] | null {
  const users = (payload as { users?: unknown } | null)?.users;
  if (!Array.isArray(users)) return null;

  return users.flatMap((entry) =>
    typeof entry?.user?._id === "string"
      ? [
          {
            user: entry.user as IUser,
            blockedAt:
              typeof entry.blockedAt === "string" ? entry.blockedAt : null,
          },
        ]
      : [],
  );
}

export function askToBlock(target: BlockTarget): void {
  getDefaultStore().set(blockTargetAtom, target);
}

function forgetPending(userId: string): void {
  const entry = waiting.get(userId);
  if (!entry) return;

  clearTimeout(entry.timer);
  waiting.delete(userId);
  getDefaultStore().set(pendingBlocksAtom, (pending) => {
    const next = { ...pending };
    delete next[userId];
    return next;
  });
}

function send(target: BlockTarget, action: BlockAction): boolean {
  const store = getDefaultStore();
  const socket = store.get(friendSocketAtom);
  if (!socket?.connected) {
    toast.warning(i18n.t("friends.toastErrors.offline"));
    return false;
  }
  if (waiting.has(target.id)) return true;

  const timer = setTimeout(() => {
    forgetPending(target.id);
    toast.warning(i18n.t("friends.toastErrors.timeout"));
  }, BLOCK_ANSWER_TIMEOUT_MS);

  waiting.set(target.id, { ...target, action, timer });
  store.set(pendingBlocksAtom, (pending) => ({
    ...pending,
    [target.id]: action,
  }));
  socket.emit(action === "block" ? "blockUser" : "unblockUser", {
    userId: target.id,
  });
  return true;
}

export function blockUser(target: BlockTarget): boolean {
  return send(target, "block");
}

export function unblockUser(target: BlockTarget): boolean {
  return send(target, "unblock");
}

export function receiveBlockedUsers(
  payload: unknown,
): (BlockTarget & { action: BlockAction })[] {
  const users = normalizeBlockedUsers(payload);
  if (!users) return [];

  getDefaultStore().set(blockedUsersAtom, users);
  const blocked = new Set(users.map((entry) => entry.user._id));
  const settled = [...waiting.values()].filter(
    ({ id, action }) => blocked.has(id) === (action === "block"),
  );
  for (const { id } of settled) forgetPending(id);
  return settled.map(({ id, nickname, action }) => ({ id, nickname, action }));
}

export function refuseBlock(userId?: string): void {
  for (const id of userId ? [userId] : [...waiting.keys()]) forgetPending(id);
}

export function forgetBlocks(): void {
  refuseBlock();
  const store = getDefaultStore();
  store.set(blockedUsersAtom, null);
  store.set(blockTargetAtom, null);
}
