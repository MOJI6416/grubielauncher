export const INVITE_ANSWER_TIMEOUT_MS = 15000;

export interface InviteTimers {
  start: (recipientId: string) => void;
  settle: (recipientId?: string) => void;
  clear: () => void;
}

export function createInviteTimers(
  onTimeout: (recipientId: string) => void,
): InviteTimers {
  const timers = new Map<string, ReturnType<typeof setTimeout>>();

  const settle = (recipientId: string) => {
    clearTimeout(timers.get(recipientId));
    timers.delete(recipientId);
  };

  return {
    start: (recipientId) => {
      settle(recipientId);
      timers.set(
        recipientId,
        setTimeout(() => {
          timers.delete(recipientId);
          onTimeout(recipientId);
        }, INVITE_ANSWER_TIMEOUT_MS),
      );
    },
    settle: (recipientId) => {
      const known = recipientId ?? timers.keys().next().value;
      if (known !== undefined) settle(known);
    },
    clear: () => {
      timers.forEach((timer) => clearTimeout(timer));
      timers.clear();
    },
  };
}
