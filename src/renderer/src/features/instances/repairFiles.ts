import type { ILocalAccount } from "@/types/Account";
import type { IServerConf } from "@/types/Server";
import type { TSettings } from "@/types/Settings";
import { VERSION_FILE_STAGES, contentPlan } from "@/shared/installPlan";
import { Mods } from "@renderer/classes/Mods";
import type { Version } from "@renderer/classes/Version";

export async function repairInstanceFiles(input: {
  version: Version;
  account: ILocalAccount;
  settings: TSettings;
  server: IServerConf | undefined;
}): Promise<void> {
  const { version, account, settings, server } = input;
  const plan = [
    ...VERSION_FILE_STAGES,
    ...contentPlan(version.version.loader.mods, server),
  ];

  await version.install(account, settings, [], {
    operation: "integrity",
    keepProgressOpen: true,
    plan,
  });

  const repaired = await new Mods(settings, version.version, server).check({
    operation: "integrity",
    plan,
  });
  if (repaired > 0) await version.save();
}
