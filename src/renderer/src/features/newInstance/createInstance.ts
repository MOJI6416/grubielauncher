import { getDefaultStore } from "jotai";
import type { IArguments } from "@/types/IArguments";
import type { Loader } from "@/types/Loader";
import type { IVersion, IVersionConf } from "@/types/IVersion";
import type { ILocalProject, IModpackExtraFile } from "@/types/ModManager";
import {
  VERSION_INSTALL_CANCELLED,
  type VersionInstallStage,
} from "@/types/InstallationProgress";
import { VERSION_FILE_STAGES, contentPlan } from "@/shared/installPlan";
import { baseProjectsOf } from "@/shared/modpackMerge";
import type { IServer } from "@/types/ServersList";
import type { LoaderVersion } from "@/types/VersionsService";
import { Mods } from "@renderer/classes/Mods";
import { Version } from "@renderer/classes/Version";
import { mergeServerLists } from "@renderer/features/servers/serverList";
import {
  accountAtom,
  networkAtom,
  pathsAtom,
  settingsAtom,
  versionsAtom,
} from "@renderer/stores/atoms";
import {
  applyBlockedModFilePaths,
  type IBlockedMod,
} from "@renderer/utilities/blockedMods";
import {
  getLocalPathFromFileUrl,
  toFileUrl,
} from "@renderer/utilities/exportVersion";
import {
  ownerRecordFor,
  sanitizeExtraFileSegments,
} from "@renderer/utilities/versionPure";
import { withCleanroomCompanions } from "./cleanroomCompanions";
import { rebaseLocalPaths } from "@renderer/features/launcherImport/rebase";
import { parseInlineImage } from "./inlineImage";
import type { AppliedPack } from "./state";
import { stripJavaOverride } from "@/shared/javaRuntime";
import {
  type InstanceSettingsOverrides,
  withoutLaunchCommands,
  withoutOverrides,
} from "@/shared/instanceSettings";
import { downloadImage } from "@renderer/utilities/imageDownload";
import { ignoreFailure } from "@renderer/utilities/ignoreFailure";
import { contentBytes, ensureDiskRoom } from "@renderer/utilities/diskRoom";
import { toast } from "@renderer/utilities/toast";
import i18n from "@renderer/i18n";
import type { OptiFineChoice } from "@/shared/optifine";
import { countFeature } from "@renderer/features/usage/usage";

const api = window.api;

const LOGO_DOWNLOAD_TIMEOUT_MS = 20000;

export const INSTANCE_FOLDER_EXISTS = "INSTANCE_FOLDER_EXISTS";
export const INSTANCE_CONTENT_FAILED = "INSTANCE_CONTENT_FAILED";

export interface CreateInstanceResult {
  instance: Version;
  extraFilesFailed: boolean;
  copyFailed: number;
}

export interface CreateInstanceRequest {
  name: string;
  image: string;
  loader: Loader;
  loaderVersion?: LoaderVersion;
  minecraftVersion: IVersion;
  mods: ILocalProject[];
  servers: IServer[];
  options: string;
  runArguments: IArguments;
  quickServer: string;
  pack: AppliedPack | null;
  blockedMods: IBlockedMod[];
  overrides?: InstanceSettingsOverrides;
  optifine?: OptiFineChoice | null;
  signal?: AbortSignal;
}

function throwIfAborted(signal?: AbortSignal): void {
  if (signal?.aborted) throw new Error(VERSION_INSTALL_CANCELLED);
}

function warnOptiFineSkipped(): void {
  toast.warning(i18n.t("optifine.create.skipped"), {
    description: i18n.t("optifine.create.skippedHint"),
  });
}

async function obtainOptiFine(
  choice: OptiFineChoice,
  signal?: AbortSignal,
): Promise<OptiFineChoice | null> {
  const close = () => void api.optifine.closeDownload().catch(ignoreFailure);
  signal?.addEventListener("abort", close, { once: true });

  try {
    const obtained = await api.optifine.obtain(choice);
    if (!obtained) warnOptiFineSkipped();
    return obtained;
  } catch {
    warnOptiFineSkipped();
    return null;
  } finally {
    signal?.removeEventListener("abort", close);
  }
}

function assertWritten(done: boolean): void {
  if (!done) throw new Error(INSTANCE_CONTENT_FAILED);
}

function imageExtension(source: string, contentType?: string): string {
  const declared = contentType?.split(";")[0]?.trim().toLowerCase();
  if (declared === "image/jpeg") return "jpg";
  if (declared === "image/png") return "png";
  if (declared === "image/webp") return "webp";

  try {
    const pathname = source.startsWith("file://")
      ? new URL(source).pathname
      : source.split("?")[0];
    const extension = decodeURIComponent(pathname)
      .split("/")
      .pop()
      ?.split(".")
      .pop()
      ?.toLowerCase();

    if (extension && ["png", "jpg", "jpeg", "webp"].includes(extension)) {
      return extension === "jpeg" ? "jpg" : extension;
    }
  } catch {}

  return "png";
}

async function persistImage(
  image: string,
  versionPath: string,
  signal?: AbortSignal,
): Promise<string> {
  if (!image) return "";

  const inline = parseInlineImage(image);
  if (inline) {
    try {
      const target = await api.path.join(
        versionPath,
        `logo.${inline.extension}`,
      );
      await api.fs.writeFile(target, inline.base64, "base64");
      return toFileUrl(target);
    } catch {
      return "";
    }
  }

  try {
    if (image.startsWith("file://")) {
      const source = getLocalPathFromFileUrl(image);
      const target = await api.path.join(
        versionPath,
        `logo.${imageExtension(image)}`,
      );
      await api.fs.copy(source, target);
      return toFileUrl(target);
    }

    const response = await downloadImage(image, {
      timeoutMs: LOGO_DOWNLOAD_TIMEOUT_MS,
      signal,
    });
    const target = await api.path.join(
      versionPath,
      `logo.${imageExtension(image, response.contentType ?? undefined)}`,
    );
    await api.fs.writeFile(
      target,
      api.file.fromBuffer(response.data),
      "binary",
    );

    return toFileUrl(target);
  } catch {
    return image;
  }
}

export function rewriteImportedLocalPaths(
  mods: ILocalProject[],
  importRoot: string,
  versionPath: string,
): void {
  const normalizedRoot = importRoot.replace(/\\/g, "/");
  const overrideRoots = [
    `${normalizedRoot}/overrides`,
    `${normalizedRoot}/client-overrides`,
  ];
  const normalizedTarget = versionPath.replace(/\\/g, "/");

  for (const mod of mods) {
    for (const file of mod.version?.files ?? []) {
      if (!file.localPath) continue;

      const normalized = file.localPath.replace(/\\/g, "/");
      const matched = overrideRoots.find((root) => normalized.startsWith(root));
      if (!matched) continue;

      const relative = normalized.slice(matched.length).replace(/^\/+/, "");
      if (!relative) continue;

      file.localPath = `${normalizedTarget}/${relative}`;
    }
  }
}

async function downloadExtraFiles(
  extraFiles: IModpackExtraFile[],
  versionPath: string,
  downloadLimit: number,
): Promise<boolean> {
  const downloads: { url: string; destination: string; group: string }[] = [];

  for (const extra of extraFiles) {
    const segments = sanitizeExtraFileSegments(extra.path);
    if (!segments) continue;

    if (extra.isClient) {
      downloads.push({
        url: extra.url,
        destination: await api.path.join(versionPath, ...segments),
        group: "other",
      });
    }

    if (extra.isServer) {
      downloads.push({
        url: extra.url,
        destination: await api.path.join(
          versionPath,
          "storage",
          "server-overrides",
          ...segments,
        ),
        group: "other",
      });
    }
  }

  if (downloads.length === 0) return true;

  return (await api.file.download(downloads, downloadLimit)) !== false;
}

export async function packOverrideRoots(packRoot: string): Promise<string[]> {
  return Promise.all(
    ["overrides", "client-overrides", "server-overrides"].map((folder) =>
      api.path.join(packRoot, folder),
    ),
  );
}

async function copyImportedFolders(
  importRoot: string,
  versionPath: string,
): Promise<void> {
  for (const folder of ["overrides", "client-overrides"]) {
    const source = await api.path.join(importRoot, folder);
    if (await api.fs.pathExists(source)) {
      assertWritten(await api.fs.copy(source, versionPath));
    }
  }

  const serverOverrides = await api.path.join(importRoot, "server-overrides");
  if (await api.fs.pathExists(serverOverrides)) {
    assertWritten(
      await api.fs.copy(
        serverOverrides,
        await api.path.join(versionPath, "storage", "server-overrides"),
      ),
    );
  }
}

export async function createInstance(
  request: CreateInstanceRequest,
): Promise<CreateInstanceResult> {
  const store = getDefaultStore();
  const account = store.get(accountAtom);
  const settings = store.get(settingsAtom);
  const paths = store.get(pathsAtom);

  if (!account) throw new Error("no account");

  const name = request.name.trim();
  const versionPath = await api.path.join(paths.minecraft, "versions", name);
  const pack = request.pack;
  const importData = pack?.importData;
  const importModpack = pack?.importModpack;
  const foreign = pack?.foreign;
  const skipContentDownload = !!importData;
  const signal = request.signal;

  throwIfAborted(signal);

  if (await api.fs.pathExists(versionPath)) {
    throw new Error(INSTANCE_FOLDER_EXISTS);
  }

  const mods = await withCleanroomCompanions(request);
  throwIfAborted(signal);

  await ensureDiskRoom(
    versionPath,
    foreign
      ? foreign.bytes
      : importData
        ? 0
        : contentBytes(mods, importModpack?.extraFiles),
    importData
      ? [importData.path]
      : importModpack
        ? await packOverrideRoots(importModpack.folderPath)
        : [],
  );

  assertWritten(await api.fs.ensure(versionPath));

  let instance: Version | undefined;
  let extraFilesFailed = false;
  let copyFailed = 0;

  try {
    throwIfAborted(signal);
    const image = await persistImage(request.image, versionPath, signal);
    const base: Partial<IVersionConf> = pack?.shareVersion
      ? withoutOverrides(pack.shareVersion)
      : importData
        ? withoutLaunchCommands(stripJavaOverride({ ...importData.conf }))
        : {};

    const existing = store.get(versionsAtom);
    const isDownloadedVersion = pack?.shareVersion
      ? pack.isOwner
        ? existing.some(
            (item) => item.version.shareCode === pack.shareVersion?.shareCode,
          )
        : true
      : false;

    const conf: IVersionConf = {
      ...base,
      name,
      version: { ...request.minecraftVersion },
      lastLaunch: undefined,
      lastUpdate: new Date(),
      downloadedVersion: isDownloadedVersion,
      shareCode: pack?.shareCode,
      build: pack?.shareVersion?.build ?? base.build ?? 0,
      runArguments: request.runArguments,
      quickServer: request.quickServer || undefined,
      image,
      loader: {
        name: request.loader,
        mods,
        version: request.loaderVersion,
        other: base.loader?.other || undefined,
      },
      ...(importModpack?.jarMods?.length
        ? { jarMods: importModpack.jarMods }
        : {}),
      ...(importModpack?.mainJar ? { mainJar: importModpack.mainJar } : {}),
      ...(importModpack?.launchOverride
        ? { launchOverride: importModpack.launchOverride }
        : {}),
      ...(importModpack?.source ? { modpack: importModpack.source } : {}),
      ...(request.overrides ? { overrides: request.overrides } : {}),
      ...(foreign ? {} : { companionMod: true }),
      optifine: undefined,
      ...(pack?.shareVersion
        ? { owner: base.owner, ownerId: base.ownerId }
        : ownerRecordFor(account)),
    };

    if (!importData) {
      if (request.options) {
        assertWritten(
          await api.fs.writeFile(
            await api.path.join(versionPath, "options.txt"),
            request.options,
            "utf-8",
          ),
        );
      }
    }

    if (importData) {
      assertWritten(await api.fs.copy(importData.path, versionPath));
    } else if (importModpack) {
      if (!foreign && importModpack.folderPath) {
        assertWritten(await api.fs.pathExists(importModpack.folderPath));
      }
      if (foreign) {
        const copied = await api.launcherImport.copy(
          foreign.id,
          versionPath,
          foreign.parts,
        );
        assertWritten(!!copied);
        copyFailed = copied?.failed.length ?? 0;
      }
      await copyImportedFolders(importModpack.folderPath, versionPath);
      if (!foreign) {
        assertWritten(
          await api.modpack.writeBase(versionPath, importModpack.folderPath, {
            versionId:
              importModpack.source?.versionId ?? importModpack.versionId ?? "",
            loaderVersion: importModpack.loaderVersion,
            projects: baseProjectsOf(importModpack.mods),
            extraFiles: importModpack.extraFiles ?? [],
            label:
              importModpack.source?.versionNumber ?? importModpack.versionLabel,
            title: importModpack.source?.title ?? importModpack.name,
          }),
        );
      }
      extraFilesFailed = !(await downloadExtraFiles(
        importModpack.extraFiles ?? [],
        versionPath,
        settings.downloadLimit,
      ));
      rewriteImportedLocalPaths(mods, importModpack.folderPath, versionPath);
      if (foreign) rebaseLocalPaths(mods, foreign.sourceRoot, versionPath);
    }

    if (!importData && request.servers.length > 0) {
      const serversPath = await api.path.join(versionPath, "servers.dat");
      const packServers =
        importModpack && (await api.fs.pathExists(serversPath))
          ? ((await api.servers.read(serversPath).catch(ignoreFailure)) ?? [])
          : [];

      assertWritten(
        await api.servers.write(
          mergeServerLists(request.servers, packServers),
          serversPath,
        ),
      );
    }

    throwIfAborted(signal);

    if (request.optifine) {
      conf.optifine =
        (await obtainOptiFine(request.optifine, signal)) ?? undefined;
      throwIfAborted(signal);
    }

    instance = new Version(conf);
    await instance.init();

    const plan: VersionInstallStage[] | undefined = skipContentDownload
      ? undefined
      : [
          ...VERSION_FILE_STAGES,
          ...contentPlan(mods),
          ...(conf.loader.other?.url ? (["other"] as const) : []),
        ];

    await instance.install(
      account,
      settings,
      [],
      {
        cleanupOnCancel: true,
        keepProgressOpen: !skipContentDownload,
        plan,
      },
      signal,
    );

    throwIfAborted(signal);

    assertWritten(await instance.save());
    if (conf.optifine) countFeature("optifine.install");

    if (!skipContentDownload) {
      const hasBlockedPaths = applyBlockedModFilePaths(
        mods,
        request.blockedMods,
      );
      if (hasBlockedPaths) instance.version.loader.mods = mods;

      const content = new Mods(settings, conf);
      await content.check({
        operation: "install",
        keepProgressOpen: !!conf.loader.other?.url,
        plan,
      });

      if (conf.loader.other?.url) {
        await content.downloadOther({ operation: "install", plan });
      }

      if (hasBlockedPaths) assertWritten(await instance.save());
    }

    throwIfAborted(signal);

    if (pack?.shareCode && isDownloadedVersion && store.get(networkAtom)) {
      await api.backend
        .modpackDownloaded(account.accessToken || "", pack.shareCode)
        .catch(ignoreFailure);
    }

    const importRoot = importData?.path ?? importModpack?.folderPath;
    if (importRoot) await api.fs.rimraf(importRoot).catch(ignoreFailure);

    if (!foreign) {
      await api.sharedSettings.markNew(versionPath).catch(ignoreFailure);
    }

    store.set(versionsAtom, [...store.get(versionsAtom), instance]);

    return { instance, extraFilesFailed, copyFailed };
  } catch (error) {
    if (instance) {
      await instance.delete(account, false).catch(ignoreFailure);
    } else {
      await api.fs.rimraf(versionPath).catch(ignoreFailure);
    }

    throw error;
  }
}
