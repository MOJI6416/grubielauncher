import type {
  ConnectivityCheckResult,
  ConnectivityEvent,
} from "@/types/Connectivity";

type Listener = (event: ConnectivityEvent) => void;

interface ActiveRun {
  events: ConnectivityEvent[];
  listeners: Map<number, Listener>;
  done: Promise<ConnectivityCheckResult[]>;
}

export function createSharedConnectivityRun(
  run: (emit: Listener) => Promise<ConnectivityCheckResult[]>,
) {
  let active: ActiveRun | null = null;

  return (
    listenerId: number,
    listener: Listener,
  ): Promise<ConnectivityCheckResult[]> => {
    if (active) {
      active.events.forEach(listener);
      active.listeners.set(listenerId, listener);
      return active.done;
    }

    const events: ConnectivityEvent[] = [];
    const listeners = new Map([[listenerId, listener]]);
    const done = run((event) => {
      events.push(event);
      listeners.forEach((notify) => notify(event));
    }).finally(() => {
      active = null;
    });

    active = { events, listeners, done };
    return done;
  };
}
