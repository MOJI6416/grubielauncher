const RELOAD_WINDOW_MS = 60_000;
const MAX_RELOADS = 2;

export function createRendererRecovery() {
  let reloads: number[] = [];

  return {
    shouldReload(reason: string, now: number): boolean {
      if (reason === "clean-exit") return false;

      reloads = reloads.filter((at) => now - at < RELOAD_WINDOW_MS);
      if (reloads.length >= MAX_RELOADS) return false;

      reloads.push(now);
      return true;
    },
  };
}
