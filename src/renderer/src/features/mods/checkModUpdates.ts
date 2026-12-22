import type { Loader } from "@/types/Loader";
import type { ILocalProject, IVersion as ModVersion } from "@/types/ModManager";
import type { UpdateChannel } from "@/shared/updateChannel";
import { ignoreFailure } from "@renderer/utilities/ignoreFailure";
import { entryKey } from "./entries";
import { listModFiles } from "./modFiles";
import {
  buildUpdateItems,
  chunkUpdateItems,
  holdOutsideChannel,
  readUpdateVerdicts,
} from "./updateQuery";
import { isCheckableProject, type UpdateState } from "./updates";

export async function checkModUpdates({
  mods,
  gameVersion,
  loader,
  channel,
  keepsUpdate,
}: {
  mods: ILocalProject[];
  gameVersion: string;
  loader: Loader;
  channel: UpdateChannel;
  keepsUpdate?: (
    current: NonNullable<ILocalProject["version"]>,
    next: ModVersion,
  ) => Promise<boolean>;
}): Promise<Map<string, UpdateState>> {
  const states = new Map<string, UpdateState>();
  const groups = new Map<string, ILocalProject[]>();

  for (const mod of mods.filter(isCheckableProject)) {
    const modLoader = String(mod.loader ?? loader);
    groups.set(modLoader, [...(groups.get(modLoader) ?? []), mod]);
  }

  for (const [groupLoader, group] of groups) {
    const versions = new Map(
      group.map((mod) => [entryKey(mod.provider, mod.id), mod.version]),
    );

    for (const items of chunkUpdateItems(buildUpdateItems(group))) {
      const response = await window.api.backend
        .checkUpdates({ gameVersion, loader: groupLoader, channel, items })
        .catch(ignoreFailure);
      const verdicts = readUpdateVerdicts(items, response?.items);
      const outcomes =
        response && !response.channel && channel !== "alpha"
          ? holdOutsideChannel(verdicts, channel)
          : verdicts;

      for (const [key, state] of outcomes) {
        const current = versions.get(key);
        const isKept =
          !keepsUpdate ||
          state.status !== "update" ||
          !state.latest ||
          !current ||
          (await keepsUpdate(current, state.latest));
        states.set(key, isKept ? state : { status: "current", latest: null });
      }
    }
  }

  return states;
}

export async function findDisabledKeys(
  versionPath: string,
  mods: ILocalProject[],
): Promise<Set<string>> {
  const disabled = new Set<string>();

  for (const mod of mods) {
    const listing = await listModFiles(versionPath, mod.projectType);
    if (
      mod.version?.files.some((file) =>
        listing.has(`${file.filename}.disabled`),
      )
    ) {
      disabled.add(entryKey(mod.provider, mod.id));
    }
  }

  return disabled;
}
