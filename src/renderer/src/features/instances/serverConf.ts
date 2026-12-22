import type { IServerConf } from "@/types/Server";
import type { Version } from "@renderer/classes/Version";
import { ignoreFailure } from "@renderer/utilities/ignoreFailure";

const api = window.api;

export async function readServerConf(
  instance: Version,
): Promise<IServerConf | undefined> {
  const file = await api.path.join(instance.versionPath, "server", "conf.json");
  if (!(await api.fs.pathExists(file).catch(ignoreFailure))) return undefined;
  return (
    (await api.fs.readJSON<IServerConf>(file, "utf-8").catch(ignoreFailure)) ??
    undefined
  );
}
