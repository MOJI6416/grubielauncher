import { ignoreFailure } from "./ignoreFailure";
import { ILocalAccount } from "@/types/Account";
import { IModpack } from "@/types/Backend";
import { IServerConf } from "@/types/Server";
import { IVersionConf } from "@/types/IVersion";
import { IServer } from "@/types/ServersList";
import { Mods } from "@renderer/classes/Mods";
import { TSettings } from "@/types/Settings";
import { Version } from "@renderer/classes/Version";
import { IArguments } from "@/types/IArguments";
import { ILocalProject, ProjectType } from "@/types/ModManager";
import i18n from "@renderer/i18n";
import { getDefaultStore } from "jotai";
import {
  accountAtom,
  pathsAtom,
  versionsAtom,
  versionsLoadedAtom,
  versionsRejectedAtom,
  versionsUnreadableAtom,
} from "@renderer/stores/atoms";
import { isSafeVersionName } from "@/shared/versionName";
import { contentPlan } from "@/shared/installPlan";
import {
  applyJarModSet,
  jarModSetOf,
  jarModsSignature,
} from "@/shared/jarMods";
import type { VersionInstallStage } from "@/types/InstallationProgress";
import { consumeRecentFailure, describeFailure } from "./failures";
import { showErrorToast } from "./errorToast";
import { toast } from "@renderer/utilities/toast";
import {
  ShareSyncInterruptedError,
  areOtherFilesEqual,
  areRunArgumentsEqual,
  formatShareDiffParts,
  getShareDiffParts,
  isShareSyncInterrupted,
  pickSyncLoaderVersion,
  preserveLocalBlockedPaths,
  shouldReportStaleLocalShareFiles,
} from "./shareSyncPure";
import { ownerRecordFor } from "./versionPure";
import { announceSavedInstance } from "@renderer/features/instances/instanceRevision";
import { loaderChangeErrorKey } from "@renderer/features/instances/loaderUpdate";
import { settleSyncedInstance } from "@renderer/features/instances/updateCheck";
export {
  isOwner,
  parseVersionOwner,
  sanitizeExtraFileSegments,
} from "./versionPure";

const api = window.api;

// Says out loud that the instance is now between two states. Used by every
// caller of syncShare, cancellation included: `showFailureToast` deliberately
// stays quiet on a cancelled operation, which is exactly the case that leaves
// the most files half-replaced.
export function reportShareSyncInterruption(error: unknown): boolean {
  if (!isShareSyncInterrupted(error)) return false;

  const title = i18n.t("versions.syncInterrupted");
  const hint = i18n.t("versions.syncInterruptedHint");

  if (error.isCancelled) {
    toast.warning(title, { description: hint });
    return true;
  }

  const cause = error.cause;
  showErrorToast(title, {
    description: hint,
    technical: cause instanceof Error ? cause.message : undefined,
  });

  return true;
}

export function localizeLoaderChangeError(error: unknown): unknown {
  const key = loaderChangeErrorKey(error);
  return key ? new Error(i18n.t(key)) : error;
}

export async function syncShare(
  version: Version,
  servers: IServer[],
  settings: TSettings,
  at: string,
  modpackOverride?: IModpack,
  account?: ILocalAccount | null,
) {
  if (!version || !version.version.shareCode)
    throw Error("not selected version");

  const modpack =
    modpackOverride ||
    (await api.backend.getModpack(at, version.version.shareCode)).data;
  if (!modpack) throw Error("not share version");

  const loaderTarget = pickSyncLoaderVersion(version.version, modpack.conf);
  if (loaderTarget && account) {
    try {
      await version.changeLoader(account, settings, loaderTarget);
    } catch (error) {
      throw localizeLoaderChangeError(error);
    }
  }

  const previousOther = version.version.loader.other;
  let isOther = false;
  if (
    !areOtherFilesEqual(modpack.conf.loader.other, version.version.loader.other)
  ) {
    version.version.loader.other = modpack.conf.loader.other;
    isOther = true;
  }

  const publishedMods = version.version.downloadedVersion
    ? modpack.conf.loader.mods
    : modpack.conf.loader.mods.filter(
        (mod) => mod.projectType !== ProjectType.WORLD,
      );

  if (
    !(await api.modManager.compareMods(
      version.version.loader.mods,
      publishedMods,
    )) ||
    isOther
  ) {
    const previousMods = version.version.loader.mods;

    preserveLocalBlockedPaths(version.version.loader.mods, publishedMods);
    version.version.loader.mods = publishedMods;

    let serverConf: IServerConf | undefined;
    try {
      const serverConfPath = await api.path.join(
        version.versionPath,
        "server",
        "conf.json",
      );
      if (await api.fs.pathExists(serverConfPath)) {
        serverConf =
          (await api.fs.readJSON<IServerConf>(serverConfPath, "utf-8")) ??
          undefined;
      }
    } catch {
      serverConf = undefined;
    }

    try {
      const versionMods = new Mods(settings, version.version, serverConf);
      const hasOtherDownload = isOther && !!version.version.loader.other?.url;
      const plan: VersionInstallStage[] = [
        ...contentPlan(version.version.loader.mods, serverConf),
        ...(hasOtherDownload ? (["other"] as const) : []),
      ];

      await versionMods.check({
        operation: "update",
        keepProgressOpen: hasOtherDownload,
        plan,
      });
      if (isOther) {
        await versionMods.downloadOther({ operation: "update", plan });
      }
    } catch (error) {
      version.version.loader.mods = previousMods;
      version.version.loader.other = previousOther;
      throw new ShareSyncInterruptedError(error);
    }
  }

  if (jarModsSignature(modpack.conf) !== jarModsSignature(version.version)) {
    const previousJar = jarModSetOf(version.version);
    const remoteJar = jarModSetOf(modpack.conf);
    applyJarModSet(version.version, remoteJar);
    const synced = await api.version
      .syncJarMods(version.versionPath, remoteJar)
      .catch(ignoreFailure);
    if (!synced) {
      applyJarModSet(version.version, previousJar);
      throw new ShareSyncInterruptedError(
        new Error("jar mods were not downloaded"),
      );
    }
  }

  let serversWritten = true;
  if (!(await api.servers.compare(modpack.conf.servers, servers))) {
    const serversPath = await api.path.join(version.versionPath, "servers.dat");
    serversWritten = await api.servers.write(modpack.conf.servers, serversPath);
  }

  if (modpack.build != version.version.build) {
    version.version.build = modpack.build;
  }

  if ((modpack.conf.description || "") !== (version.version.description || "")) {
    version.version.description = modpack.conf.description || "";
  }

  if (modpack.conf.image != version.version.image) {
    const logoPath = await api.path.join(version.versionPath, "logo.png");
    version.version.image = modpack.conf.image;
    if (modpack.conf.image) {
      try {
        const response = await fetch(modpack.conf.image);
        if (!response.ok) throw new Error("logo fetch failed");
        const newFile = await response.blob();
        await api.fs.writeFile(
          logoPath,
          new Uint8Array(await newFile.arrayBuffer()),
        );
      } catch {}
    } else {
      await api.fs.rimraf(logoPath);
    }
  }

  if (
    !areRunArgumentsEqual(
      modpack.conf.runArguments,
      version.version.runArguments,
    )
  ) {
    version.version.runArguments = modpack.conf.runArguments;
  }

  if (modpack.conf.quickServer != version.version.quickServer) {
    version.version.quickServer = modpack.conf.quickServer;
  }

  if (!(await version.save())) {
    throw new Error("share sync did not save the instance config");
  }

  announceSavedInstance();

  if (!serversWritten) {
    throw new Error("share sync did not write servers.dat");
  }

  settleSyncedInstance(version, modpack);

  return version;
}

export async function checkDiffenceUpdateData(
  {
    version,
    versionPath,
    servers,
    mods,
    runArguments,
    logo,
    quickServer,
  }: {
    version: IVersionConf;
    versionPath: string;
    servers: IServer[];
    mods: ILocalProject[];
    runArguments: IArguments;
    logo: string;
    quickServer: string | undefined;
  },
  at: string,
  modpackOverride?: IModpack,
) {
  if (!version.shareCode) return "";

  const isOwner = !version.downloadedVersion && version.shareCode;

  const modpack =
    modpackOverride ||
    (await api.backend.getModpack(at, version.shareCode)).data;
  if (!modpack) throw Error("not found");

  const hasStaleLocalShareFiles = shouldReportStaleLocalShareFiles(
    !!isOwner,
    mods,
    version.shareCode,
  );
  const comparable = (list: ILocalProject[]) =>
    isOwner
      ? list.filter((mod) => mod.projectType !== ProjectType.WORLD)
      : list;
  const modsEqual =
    (await api.modManager.compareMods(
      comparable(modpack.conf.loader.mods),
      comparable(mods),
    )) &&
    !hasStaleLocalShareFiles &&
    jarModsSignature(modpack.conf) === jarModsSignature(version);
  const serversEqual = await api.servers.compare(modpack.conf.servers, servers);

  const optionsPath = await api.path.join(versionPath, "options.txt");
  let options = "";

  if (await api.fs.pathExists(optionsPath))
    options = await api.fs.readFile(optionsPath, "utf-8");

  const diff = formatShareDiffParts(
    getShareDiffParts({
      isOwner: !!isOwner,
      remoteName: modpack.conf.name,
      currentName: version.name,
      remoteDescription: modpack.conf.description,
      currentDescription: version.description,
      remoteImage: modpack.conf.image,
      currentLogo: logo,
      modsEqual,
      serversEqual,
      remoteQuickServer: modpack.conf.quickServer,
      currentQuickServer: quickServer,
      remoteRunArguments: modpack.conf.runArguments,
      currentRunArguments: runArguments,
      remoteOptions: modpack.conf.options,
      currentOptions: options,
      remoteOther: modpack.conf.loader.other,
      currentOther: version.loader.other,
      remoteLoaderVersion: modpack.conf.loader.version?.id,
      currentLoaderVersion: version.loader.version?.id,
    }),
  );

  return diff;
}

export class InstanceLibraryUnreadableError extends Error {
  readonly code = "instance_library_unreadable";
  readonly reason: string;

  constructor(reason: string) {
    super("Instance library could not be read");
    this.name = "InstanceLibraryUnreadableError";
    this.reason = reason;
  }
}

export async function readVerions(
  launcherPath: string,
  account: ILocalAccount | null,
) {
  const versionsPath = await api.path.join(
    launcherPath,
    "minecraft",
    "versions",
  );
  const directories = await api.fs.getDirectories(versionsPath);

  if (directories.length === 0) {
    const failure = consumeRecentFailure({ channels: ["fs:getDirectories"] });
    if (failure) {
      throw new InstanceLibraryUnreadableError(
        failure.cause === "unknown"
          ? i18n.t("versions.libraryUnreadableHint")
          : `${i18n.t("versions.libraryUnreadableHint")}
${describeFailure(failure).text}`,
      );
    }
  }

  const rejected: { folder: string; unreadable?: string }[] = [];

  const results = await Promise.all(
    directories.map(async (directory) => {
      try {
        const confPath = await api.path.join(
          versionsPath,
          directory,
          "version.json",
        );

        if (!(await api.fs.pathExists(confPath))) return null;

        if (!isSafeVersionName(directory)) {
          rejected.push({ folder: directory });
          return null;
        }

        const conf: IVersionConf | null = await api.fs.readJSON(
          confPath,
          "utf-8",
        );
        if (!conf) throw new Error(`Unreadable version config: ${confPath}`);

        if (conf.name != directory) conf.name = directory;

        const version = new Version(conf);

        await version.init();

        return version;
      } catch (error) {
        console.error(`[versions] failed to read version ${directory}`, error);

        rejected.push({
          folder: directory,
          unreadable: error instanceof Error ? error.message : String(error),
        });

        return null;
      }
    }),
  );

  getDefaultStore().set(
    versionsRejectedAtom,
    rejected.sort((a, b) => a.folder.localeCompare(b.folder)),
  );

  const versions = results.filter(
    (version): version is Version => version !== null,
  );
  await claimUnownedInstances(versions, account);
  return versions;
}

export async function claimUnownedInstances(
  versions: Version[],
  account: ILocalAccount | null,
) {
  if (!account) return;

  await Promise.all(
    versions.map(async (version) => {
      if (version.version.owner || version.version.ownerId) return;
      Object.assign(version.version, ownerRecordFor(account));
      await version.save().catch((error) =>
        console.error(`[versions] failed to save the owner of ${version.version.name}`, error),
      );
    }),
  );
}

export async function reloadInstanceLibrary(): Promise<boolean> {
  const store = getDefaultStore();
  const { launcher } = store.get(pathsAtom);
  if (!launcher) return false;

  store.set(versionsUnreadableAtom, null);
  store.set(versionsLoadedAtom, false);

  try {
    const instances = await readVerions(
      launcher,
      store.get(accountAtom) ?? null,
    );
    store.set(versionsAtom, instances);
    return true;
  } catch (error) {
    store.set(
      versionsUnreadableAtom,
      error instanceof InstanceLibraryUnreadableError
        ? error.reason
        : i18n.t("versions.libraryUnreadableHint"),
    );
    return false;
  } finally {
    store.set(versionsLoadedAtom, true);
  }
}
