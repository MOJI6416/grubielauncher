import { useEffect, useMemo, useState } from "react";
import { cn } from "@/lib/utils";
import type { Loader } from "@/types/Loader";
import { LoaderIcon } from "@renderer/components/Loaders";
import { resolveLocalImage } from "@renderer/utilities/localMedia";
import { toFileUrl } from "@renderer/utilities/exportVersion";
import { useThumbnail } from "@renderer/features/screenshots/thumbnails";
import { sortScreenshots } from "./instanceOverview";
import { useInstanceDataRevision } from "./instanceRevision";

type Latest = { revision: number; path: string | null };

const latestCache = new Map<string, Latest>();
const latestInflight = new Map<string, Promise<string | null>>();

async function findLatest(folder: string): Promise<string | null> {
  const api = window.api;
  const shots = api.path.join(folder, "screenshots");
  try {
    if (!(await api.fs.pathExists(shots))) return null;
    const [newest] = sortScreenshots(await api.fs.readdir(shots));
    return newest ? api.path.join(shots, newest) : null;
  } catch {
    return null;
  }
}

export function latestScreenshot(
  folder: string,
  revision: number,
): Promise<string | null> {
  const cached = latestCache.get(folder);
  if (cached && cached.revision === revision) {
    return Promise.resolve(cached.path);
  }

  const key = `${folder}|${revision}`;
  let request = latestInflight.get(key);
  if (!request) {
    request = findLatest(folder)
      .then((path) => {
        latestCache.set(folder, { revision, path });
        return path;
      })
      .finally(() => latestInflight.delete(key));
    latestInflight.set(key, request);
  }
  return request;
}

function useLatestScreenshot(folder: string | undefined): string | null {
  const revision = useInstanceDataRevision();
  const cached = folder ? latestCache.get(folder) : undefined;
  const [found, setFound] = useState<{ key: string; path: string | null }>();
  const key = folder ? `${folder}|${revision}` : "";

  useEffect(() => {
    if (!folder) return;
    let alive = true;
    void latestScreenshot(folder, revision).then((path) => {
      if (alive) setFound({ key: `${folder}|${revision}`, path });
    });
    return () => {
      alive = false;
    };
  }, [folder, revision]);

  if (!folder) return null;
  if (found?.key === key) return found.path;
  return cached?.path ?? null;
}

export function useCoverPicture(
  image: string | null | undefined,
  folder: string | undefined,
): string | null {
  const logo = resolveLocalImage(image);
  const shot = useLatestScreenshot(logo ? undefined : folder);
  const shotUrl = useMemo(
    () => (shot ? resolveLocalImage(toFileUrl(shot)) : null),
    [shot],
  );
  return logo || shotUrl;
}

function ShotImage({ path, eager }: { path: string; eager?: boolean }) {
  const { url } = useThumbnail(path);
  if (!url) return null;

  return (
    <img
      src={url}
      alt=""
      draggable={false}
      loading={eager ? "eager" : "lazy"}
      decoding="async"
      className="absolute inset-0 size-full object-cover"
    />
  );
}

export function InstanceCover({
  image,
  folder,
  loader,
  className,
  iconClassName,
  eager,
  morph,
  morphTarget,
}: {
  image?: string | null;
  folder?: string;
  loader?: string;
  className?: string;
  iconClassName?: string;
  eager?: boolean;
  morph?: string;
  morphTarget?: boolean;
}) {
  const source = resolveLocalImage(image);
  const [brokenSource, setBrokenSource] = useState("");
  const hasLogo = Boolean(source) && source !== brokenSource;
  const shot = useLatestScreenshot(hasLogo ? undefined : folder);

  return (
    <span
      data-morph={morph}
      data-morph-target={morphTarget || undefined}
      className={cn(
        "relative flex shrink-0 items-center justify-center overflow-hidden bg-surface-3 select-none",
        className,
      )}
    >
      {hasLogo ? (
        <img
          src={source}
          alt=""
          draggable={false}
          loading={eager ? "eager" : "lazy"}
          decoding="async"
          onError={() => setBrokenSource(source)}
          className="size-full object-cover"
        />
      ) : (
        <>
          <LoaderIcon
            loader={(loader ?? "vanilla") as Loader}
            className={cn("size-[42%] opacity-70", iconClassName)}
          />
          {shot && <ShotImage path={shot} eager={eager} />}
        </>
      )}
    </span>
  );
}
