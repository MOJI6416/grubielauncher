import type { ILocalProject } from "@/types/ModManager";
import {
  changedFileNames,
  diffContent,
  type ContentDiff,
} from "@renderer/features/instances/contentChanges";
import { buildDependencyGraph } from "@renderer/utilities/mod";
import { isTrackedOnDisk } from "./entries";
import { forgetModFiles, isInListing, listModFiles } from "./modFiles";

export function arrivedItems(diff: ContentDiff): ILocalProject[] {
  return [
    ...diff.added,
    ...diff.changed
      .filter(
        (change) => change.before.version?.id !== change.after.version?.id,
      )
      .map((change) => change.after),
  ];
}

export function requiredItems(
  mods: ILocalProject[],
  owners: readonly ILocalProject[],
): ILocalProject[] {
  const graph = buildDependencyGraph(mods);
  const own = new Set(owners.map(graph.keyOf));
  const required = new Set<string>();
  const queue = [...own];

  for (let index = 0; index < queue.length; index++) {
    for (const key of graph.catalogDependencies.get(queue[index]) ?? []) {
      if (own.has(key) || required.has(key)) continue;
      required.add(key);
      queue.push(key);
    }
  }

  return mods.filter((mod) => required.has(graph.keyOf(mod)));
}

export async function itemsWithoutFile(
  versionPath: string,
  items: readonly ILocalProject[],
): Promise<ILocalProject[]> {
  const tracked = items.filter(
    (item) =>
      isTrackedOnDisk(item.projectType) &&
      Boolean(item.version?.files[0]?.filename) &&
      item.version?.files[0]?.isClient !== false,
  );
  const types = [...new Set(tracked.map((item) => item.projectType))];
  const listings = new Map(
    await Promise.all(
      types.map(async (type) => {
        await forgetModFiles(versionPath, type);
        return [type, await listModFiles(versionPath, type)] as const;
      }),
    ),
  );

  return tracked.filter((item) => {
    const listing = listings.get(item.projectType);
    const fileName = item.version?.files[0]?.filename;
    return Boolean(listing && fileName && !isInListing(listing, fileName));
  });
}

export async function requiredWithoutFile(
  versionPath: string,
  mods: ILocalProject[],
  owners: readonly ILocalProject[],
): Promise<ILocalProject[]> {
  if (owners.length === 0) return [];
  return itemsWithoutFile(versionPath, requiredItems(mods, owners));
}

export async function filesToSync(
  versionPath: string,
  before: readonly ILocalProject[],
  after: ILocalProject[],
  refetch: readonly ILocalProject[] = [],
): Promise<string[]> {
  const diff = diffContent(before, after);
  const required = await requiredWithoutFile(versionPath, after, [
    ...arrivedItems(diff),
    ...refetch,
  ]);
  return changedFileNames(diff, [...refetch, ...required]);
}
