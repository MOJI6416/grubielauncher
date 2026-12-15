import { getDefaultStore } from "jotai";
import i18n, { changeAppLanguage } from "@renderer/i18n";
import { normalizeSettings, TSettings } from "@/types/Settings";
import { loadAccounts } from "@renderer/features/accounts/loadAccounts";
import { hydrateInstancesFile } from "@renderer/features/instances/instancesStore";
import { hydrateUserThemes } from "@renderer/features/theme/themesStore";
import {
  forgetLegacyViewPrefs,
  migrateInstancesViewPrefs,
  readLegacyViewPrefs,
} from "@renderer/features/instances/viewPrefsMigration";
import { checkWhatsNewAfterInit } from "@renderer/features/whatsNew/whatsNewStore";
import { startStreamingWatch } from "@renderer/features/streamer/streamerMode";
import {
  accountAtom,
  pathsAtom,
  selectedVersionAtom,
  settingsAtom,
  versionsAtom,
  versionsLoadedAtom,
  versionsUnreadableAtom,
} from "@renderer/stores/atoms";
import { showFailureToast } from "@renderer/utilities/failures";
import { patchSettings } from "@renderer/utilities/persistSettings";
import {
  claimUnownedInstances,
  InstanceLibraryUnreadableError,
  readVerions,
} from "@renderer/utilities/version";
import {
  pickLastPlayedInstance,
  resolveBootstrapLanguage,
} from "./bootstrapPlan";
import { migrateInstanceConfs } from "./migrateInstanceConfs";
import { ignoreFailure } from "@renderer/utilities/ignoreFailure";
import { uiJournal } from "@renderer/utilities/journal";
import {
  fitDefaultMemory,
  toTotalMemoryMb,
} from "@renderer/features/settings/memory";
import { sweepParked } from "@renderer/utilities/removeWithUndo";

const api = window.api;

async function loadSettings(launcherPath: string): Promise<TSettings> {
  const store = getDefaultStore();
  const [systemLocale, totalBytes] = await Promise.all([
    api.other.getLocale(),
    api.os.totalmem().catch(ignoreFailure),
  ]);
  const settingsConfPath = await api.path.join(launcherPath, "settings.json");

  let rawData: Partial<TSettings> | null = null;
  if (await api.fs.pathExists(settingsConfPath)) {
    try {
      rawData = await api.fs.readJSON(settingsConfPath, "utf-8");
    } catch {
      rawData = null;
    }
  }

  const normalized = normalizeSettings(
    rawData,
    resolveBootstrapLanguage(systemLocale, i18n.language),
  );
  const totalMb = toTotalMemoryMb(totalBytes ?? 0);
  const data = {
    ...normalized,
    xmx: fitDefaultMemory(normalized.xmx, totalMb),
  };
  if (data.xmx !== normalized.xmx) {
    uiJournal.info("settings", "default memory fitted to this computer", {
      from: normalized.xmx,
      to: data.xmx,
      totalMb,
    });
  }
  if (rawData === null || data.xmx !== normalized.xmx) {
    await api.fs.writeJSON(settingsConfPath, data);
  }

  store.set(settingsAtom, data);
  await Promise.all([
    changeAppLanguage(data.lang),
    startStreamingWatch(data.streamerModeAuto),
  ]);
  return data;
}

export async function runBootstrap(
  isCancelled: () => boolean,
): Promise<void> {
  const store = getDefaultStore();

  try {
    const paths = await api.other.getPaths();
    if (isCancelled()) return;

    store.set(pathsAtom, paths);

    const versionsPath = await api.path.join(paths.minecraft, "versions");
    const versionsEnsured = api.fs.ensure(versionsPath);
    const versionsRead = versionsEnsured.then(() =>
      readVerions(paths.launcher, null),
    );
    versionsRead.catch(ignoreFailure);

    const [settingsData] = await Promise.all([
      loadSettings(paths.launcher),
      loadAccounts(),
      hydrateInstancesFile(paths.launcher),
      hydrateUserThemes(paths.launcher),
    ]);
    if (isCancelled()) return;

    const legacyViewPatch = migrateInstancesViewPrefs(
      settingsData,
      readLegacyViewPrefs(),
    );
    if (legacyViewPatch) {
      await patchSettings(legacyViewPatch).catch(ignoreFailure);
    }
    forgetLegacyViewPrefs();

    await versionsEnsured;

    try {
      const instances = await versionsRead;
      await claimUnownedInstances(instances, store.get(accountAtom) ?? null);
      await migrateInstanceConfs(paths.launcher, instances).catch(() => 0);
      if (!isCancelled()) {
        store.set(versionsUnreadableAtom, null);
        store.set(versionsAtom, instances);
        void sweepParked(instances.map((instance) => instance.versionPath));

        const lastPlayed = pickLastPlayedInstance(instances);
        if (lastPlayed && !store.get(selectedVersionAtom)) {
          store.set(selectedVersionAtom, lastPlayed);
        }
      }
    } catch (error) {
      console.error("[versions] failed to read the instance library", error);
      if (!isCancelled()) {
        store.set(
          versionsUnreadableAtom,
          error instanceof InstanceLibraryUnreadableError
            ? error.reason
            : i18n.t("versions.libraryUnreadableHint"),
        );
      }
    }

    if (isCancelled()) return;

    await checkWhatsNewAfterInit(paths.launcher, settingsData.lang);
  } catch (err) {
    console.error("Init error:", err);
    if (!isCancelled()) {
      showFailureToast(i18n.t("app.initError"), err);
    }
  } finally {
    if (!isCancelled()) store.set(versionsLoadedAtom, true);
  }
}
