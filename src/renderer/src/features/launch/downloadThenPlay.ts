import { getDefaultStore } from "jotai";
import type { ILocalAccount } from "@/types/Account";
import type { TSettings } from "@/types/Settings";
import { VERSION_INSTALL_CANCELLED } from "@/types/InstallationProgress";
import i18n from "@renderer/i18n";
import type { Version } from "@renderer/classes/Version";
import { bumpInstanceDataRevision } from "@renderer/features/instances/instanceRevision";
import { repairInstanceFiles } from "@renderer/features/instances/repairFiles";
import { readServerConf } from "@renderer/features/instances/serverConf";
import { internetAtom, versionsAtom } from "@renderer/stores/atoms";
import {
  applyBlockedModFilePaths,
  checkBlockedMods,
  type IBlockedMod,
} from "@renderer/utilities/blockedMods";
import { showErrorToast } from "@renderer/utilities/errorToast";
import { showFailureToast } from "@renderer/utilities/failures";
import { preload } from "@renderer/utilities/lazyPreload";
import { toast } from "@renderer/utilities/toast";
import {
  blockedModsAtom,
  blockedModsOpenAtom,
  blockedModsResumeAtom,
} from "./atoms";
import { LazyBlockedMods } from "./lazyDialogs";

let downloading = false;

export async function downloadThenPlay(input: {
  version: Version;
  account: ILocalAccount;
  settings: TSettings;
  play: () => Promise<void>;
}): Promise<void> {
  const { version, account, settings, play } = input;
  const store = getDefaultStore();
  const t = i18n.t.bind(i18n);
  const subject = version.version.name;

  if (downloading) return;
  if (!store.get(internetAtom)) {
    showErrorToast(t("versions.state.notInstalled"), {
      subject,
      description: t("versions.integrityBlocked.offline"),
    });
    return;
  }

  const download = async (resolved: IBlockedMod[]): Promise<boolean> => {
    toast.info(t("versions.startsAfterDownload"), { subject });

    try {
      if (applyBlockedModFilePaths(version.version.loader.mods, resolved)) {
        await version.save();
      }
      await repairInstanceFiles({
        version,
        account,
        settings,
        server: await readServerConf(version),
      });
      if (!version.hasManifest) throw new Error("version manifest is missing");
      return true;
    } catch (error) {
      const isCancelled =
        error instanceof Error && error.message === VERSION_INSTALL_CANCELLED;
      if (!isCancelled) {
        showFailureToast(t("versions.integrityError"), error, { subject });
      }
      return false;
    } finally {
      bumpInstanceDataRevision();
      store.set(versionsAtom, [...store.get(versionsAtom)]);
    }
  };

  const run = async (resolved: IBlockedMod[]) => {
    downloading = true;
    let ready = false;
    try {
      ready = await download(resolved);
    } finally {
      downloading = false;
    }
    if (ready) await play();
  };

  downloading = true;
  const checked = await checkBlockedMods(
    version.version.loader.mods ?? [],
    version.versionPath,
  )
    .catch((error) => {
      showFailureToast(t("versions.integrityError"), error, { subject });
      return null;
    })
    .finally(() => {
      downloading = false;
    });
  if (!checked) return;

  const { blockedMods, mods } = checked;
  version.version.loader.mods = mods;

  if (blockedMods.length === 0) {
    await run([]);
    return;
  }

  preload(LazyBlockedMods.preload);
  store.set(blockedModsAtom, blockedMods);
  store.set(blockedModsResumeAtom, {
    run: async (resolved) => {
      if (resolved) await run(resolved);
    },
  });
  store.set(blockedModsOpenAtom, true);
}
