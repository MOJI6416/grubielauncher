import { useAtomValue } from "jotai";
import { ProjectType } from "@/types/ModManager";
import type { ILocalProject } from "@/types/ModManager";
import { resolveUpdateChannel } from "@/shared/updateChannel";
import { settingsAtom } from "@renderer/stores/atoms";
import { Version } from "@renderer/classes/Version";
import { useUpdateCheck } from "@renderer/features/mods/useUpdateCheck";

export function useModUpdateCount(
  instance: Version | undefined,
  mods: ILocalProject[],
  enabled: boolean,
): number {
  const settings = useAtomValue(settingsAtom);
  const channel = resolveUpdateChannel({
    instance: instance?.version.updateChannel,
    global: settings.modUpdateChannel,
    gameVersionType: instance?.version.version.type,
  });

  const check = useUpdateCheck({
    mods,
    projectType: ProjectType.MOD,
    gameVersion: instance?.version.version.id,
    loader: instance?.version.loader.name ?? "",
    channel,
    enabled: enabled && !!instance,
  });

  return check.updatable.size;
}
