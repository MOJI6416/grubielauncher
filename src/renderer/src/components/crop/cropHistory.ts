export interface History<T> {
  past: T[];
  present: T;
  future: T[];
  group: string | null;
}

const LIMIT = 100;
const GESTURE_PAUSE_MS = 600;

export function startHistory<T>(present: T): History<T> {
  return { past: [], present, future: [], group: null };
}

export function commit<T>(
  history: History<T>,
  next: T,
  group: string | null = null,
): History<T> {
  if (Object.is(next, history.present)) return history;
  if (group !== null && group === history.group) {
    return { ...history, present: next, future: [] };
  }
  return {
    past: [...history.past, history.present].slice(-LIMIT),
    present: next,
    future: [],
    group,
  };
}

export function groupStart<T>(history: History<T>, group: string): T {
  const start = history.group === group ? history.past.at(-1) : undefined;
  return start ?? history.present;
}

export interface Gesture {
  id: string;
  kind: string;
  at: number;
}

export function continueGesture(
  previous: Gesture | null,
  kind: string,
  now: number,
): Gesture {
  const isSame =
    previous?.kind === kind && now - previous.at < GESTURE_PAUSE_MS;
  return { id: isSame ? previous.id : `${kind}:${now}`, kind, at: now };
}

export function undo<T>(history: History<T>): History<T> {
  const previous = history.past.at(-1);
  if (previous === undefined) return history;
  return {
    past: history.past.slice(0, -1),
    present: previous,
    future: [history.present, ...history.future],
    group: null,
  };
}

export function redo<T>(history: History<T>): History<T> {
  const [next, ...future] = history.future;
  if (next === undefined) return history;
  return {
    past: [...history.past, history.present],
    present: next,
    future,
    group: null,
  };
}
