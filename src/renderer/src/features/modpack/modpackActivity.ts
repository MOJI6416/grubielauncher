import { atom, getDefaultStore } from "jotai";

export type ModpackActivity = "applying" | "rollingBack";

export const modpackActivityAtom = atom<
  Partial<Record<string, ModpackActivity>>
>({});

export async function runModpackActivity<T>(
  versionPath: string,
  activity: ModpackActivity,
  work: () => Promise<T>,
): Promise<T | null> {
  const store = getDefaultStore();
  if (store.get(modpackActivityAtom)[versionPath]) return null;

  store.set(modpackActivityAtom, (current) => ({
    ...current,
    [versionPath]: activity,
  }));
  try {
    return await work();
  } finally {
    store.set(modpackActivityAtom, (current) => {
      const rest = { ...current };
      delete rest[versionPath];
      return rest;
    });
  }
}
