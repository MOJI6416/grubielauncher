import { useEffect, useState } from "react";
import type { IVersionSession } from "@/types/VersionStatistics";
import { sortScreenshots } from "./instanceOverview";
import { useInstanceDataRevision } from "./instanceRevision";
import { ignoreFailure } from "@renderer/utilities/ignoreFailure";

const api = window.api;

const sizeCache = new Map<string, { revision: number; size: number | null }>();

export function useInstanceDiskUsage(versionPath: string | undefined): {
  size: number | null;
  isUnknown: boolean;
} {
  const revision = useInstanceDataRevision();
  const [size, setSize] = useState<number | null>(() =>
    versionPath ? (sizeCache.get(versionPath)?.size ?? null) : null,
  );
  const [isUnknown, setIsUnknown] = useState(() =>
    versionPath ? sizeCache.get(versionPath)?.size === null : false,
  );

  useEffect(() => {
    if (!versionPath) {
      setSize(null);
      setIsUnknown(false);
      return;
    }

    const cached = sizeCache.get(versionPath);
    if (cached && cached.revision === revision) {
      setSize(cached.size);
      setIsUnknown(cached.size === null);
      return;
    }

    let cancelled = false;
    setSize(cached?.size ?? null);
    setIsUnknown(false);

    void (async () => {
      const total =
        (await api.file.getTotalSizes([versionPath]).catch(ignoreFailure)) ??
        null;
      if (cancelled) return;
      sizeCache.set(versionPath, { revision, size: total });
      setSize(total);
      setIsUnknown(total === null);
    })();

    return () => {
      cancelled = true;
    };
  }, [versionPath, revision]);

  return { size, isUnknown };
}

export interface InstanceScreenshot {
  name: string;
  path: string;
}

const screenshotCache = new Map<
  string,
  { screenshots: InstanceScreenshot[]; folder: string }
>();

export function useInstanceScreenshots(
  versionPath: string | undefined,
  limit: number,
): { screenshots: InstanceScreenshot[] | null; folder: string } {
  const cacheKey = `${versionPath ?? ""}|${limit}`;
  const [screenshots, setScreenshots] = useState<InstanceScreenshot[] | null>(
    () => screenshotCache.get(cacheKey)?.screenshots ?? null,
  );
  const [folder, setFolder] = useState(
    () => screenshotCache.get(cacheKey)?.folder ?? "",
  );
  const revision = useInstanceDataRevision();

  useEffect(() => {
    if (!versionPath) {
      setScreenshots([]);
      setFolder("");
      return;
    }

    let cancelled = false;

    void (async () => {
      try {
        const directory = await api.path.join(versionPath, "screenshots");
        if (cancelled) return;
        setFolder(directory);

        if (!(await api.fs.pathExists(directory))) {
          screenshotCache.set(cacheKey, { screenshots: [], folder: directory });
          if (!cancelled) setScreenshots([]);
          return;
        }

        const names = sortScreenshots(await api.fs.readdir(directory)).slice(
          0,
          limit,
        );

        const entries: InstanceScreenshot[] = [];
        for (const name of names) {
          entries.push({ name, path: await api.path.join(directory, name) });
        }

        screenshotCache.set(cacheKey, {
          screenshots: entries,
          folder: directory,
        });
        if (!cancelled) setScreenshots(entries);
      } catch {
        if (!cancelled) setScreenshots([]);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [versionPath, limit, revision, cacheKey]);

  return { screenshots, folder };
}

export interface InstanceContents {
  worlds: number;
  hasSaves: boolean;
  hasConfigs: boolean;
  hasStatistics: boolean;
  savesUnknown: boolean;
  ready: boolean;
}

const EMPTY_CONTENTS: InstanceContents = {
  worlds: 0,
  hasSaves: false,
  hasConfigs: false,
  hasStatistics: false,
  savesUnknown: false,
  ready: false,
};

export function useInstanceContents(
  versionPath: string | undefined,
): InstanceContents {
  const [contents, setContents] = useState<InstanceContents>(EMPTY_CONTENTS);
  const revision = useInstanceDataRevision();

  useEffect(() => {
    if (!versionPath) {
      setContents(EMPTY_CONTENTS);
      return;
    }

    let cancelled = false;
    let savesFailed = false;

    void (async () => {
      const next: InstanceContents = { ...EMPTY_CONTENTS, ready: true };

      try {
        const saves = await api.path.join(versionPath, "saves");
        if (await api.fs.pathExists(saves)) {
          next.hasSaves = true;
          const counted = await api.worlds.count(versionPath);
          if (counted === null) savesFailed = true;
          else next.worlds = counted;
        }
      } catch {
        savesFailed = true;
      }

      try {
        const config = await api.path.join(versionPath, "config");
        next.hasConfigs = await api.fs.pathExists(config);
      } catch {}

      try {
        const stats = await api.path.join(versionPath, "statistics.json");
        next.hasStatistics = await api.fs.pathExists(stats);
      } catch {}

      next.savesUnknown = next.hasSaves && savesFailed;

      if (!cancelled) setContents(next);
    })();

    return () => {
      cancelled = true;
    };
  }, [versionPath, revision]);

  return contents;
}

export function useInstanceSessions(
  versionPath: string | undefined,
): IVersionSession[] | null {
  const [loaded, setLoaded] = useState<{
    path: string;
    sessions: IVersionSession[];
  } | null>(null);
  const revision = useInstanceDataRevision();

  useEffect(() => {
    if (!versionPath) return;

    let cancelled = false;
    const settle = (sessions: IVersionSession[]) => {
      if (!cancelled) setLoaded({ path: versionPath, sessions });
    };

    void (async () => {
      try {
        const path = await api.path.join(versionPath, "sessions.json");
        if (!(await api.fs.pathExists(path))) {
          settle([]);
          return;
        }

        const sessions = await api.fs.readJSON<IVersionSession[]>(
          path,
          "utf-8",
        );
        settle(Array.isArray(sessions) ? sessions : []);
      } catch {
        settle([]);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [versionPath, revision]);

  if (!versionPath) return [];
  return loaded?.path === versionPath ? loaded.sessions : null;
}
