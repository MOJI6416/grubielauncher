const api = window.api;

let holders = 0;

export async function clearLauncherTemp(launcherPath?: string) {
  if (!launcherPath || holders > 0) return;

  try {
    const target = await api.path.join(launcherPath, "temp");
    if (holders === 0) await api.fs.rimraf(target);
  } catch {}
}

export async function withLauncherTemp<T>(work: () => Promise<T>): Promise<T> {
  holders += 1;
  try {
    return await work();
  } finally {
    holders -= 1;
  }
}
