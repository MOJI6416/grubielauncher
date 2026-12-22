export const STOP_ANSWER = "__stopped__";

interface Waiter {
  owner: string | undefined;
  resolve: (value: string | null) => void;
}

const waiters = new Map<string, Waiter>();

export function waitForUser(
  id: string,
  owner?: string,
): Promise<string | null> {
  return new Promise((resolve) => {
    waiters.set(id, { owner, resolve });
  });
}

export function answerUser(id: string, value: string | null): void {
  const waiter = waiters.get(id);
  if (!waiter) return;

  waiters.delete(id);
  waiter.resolve(value);
}

function release(value: string | null, owner: string | undefined): void {
  for (const [id, waiter] of [...waiters.entries()]) {
    if (owner !== undefined && waiter.owner !== owner) continue;
    waiters.delete(id);
    waiter.resolve(value);
  }
}

export function cancelWaiters(owner?: string): void {
  release(null, owner);
}

export function stopWaiters(owner?: string): void {
  release(STOP_ANSWER, owner);
}
