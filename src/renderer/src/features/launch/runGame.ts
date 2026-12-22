import { getDefaultStore } from "jotai";
import { readUnverifiedJwtPayload } from "@/shared/jwtPayload";
import { toast } from "@renderer/utilities/toast";
import i18n from "@renderer/i18n";
import { IAuth } from "@/types/Account";
import { IConsole } from "@/types/Console";
import { IServer } from "@/types/ServersList";
import { diffModpackProjects } from "@/shared/modpackDiff";
import { resolveInstanceSettings } from "@/shared/instanceSettings";
import { isLaunchRefusal, isWorldBusyRefusal } from "@/shared/launchCommand";
import {
  accountIdentity,
  decodeAccountToken,
} from "@renderer/features/accounts/identity";
import { adoptCanonicalShareCode } from "@renderer/features/instances/shareIdentity";
import {
  accountAtom,
  accountsAtom,
  authDataAtom,
  consolesAtom,
  friendSocketAtom,
  installActiveAtom,
  isRunningAtom,
  networkAtom,
  ownPresenceAtom,
  pathsAtom,
  selectedVersionAtom,
  settingsAtom,
} from "@renderer/stores/atoms";
import {
  ensureAccountSession,
  isAccountSessionRefreshError,
} from "@renderer/utilities/accountSession";
import { showErrorToast } from "@renderer/utilities/errorToast";
import { openAccounts } from "@renderer/features/accounts/addAccountRequest";
import {
  consumeRecentFailure,
  showFailureToast,
} from "@renderer/utilities/failures";
import { uiJournal } from "@renderer/utilities/journal";
import { playSound } from "@renderer/utilities/sound";
import { isBisectActive } from "@renderer/features/bisect/bisectStore";
import { checkDiffenceUpdateData } from "@renderer/utilities/version";
import { isOwnInstance } from "@renderer/utilities/versionPure";
import {
  launchCheckFailedAtom,
  launchMemoryWarningAtom,
  launchServersAtom,
  launchUpdateDiffAtom,
  launchUpdateOpenAtom,
  launchUpdateRemoteServersAtom,
  pendingLaunchAtom,
} from "./atoms";
import {
  nextInstanceNumber,
  readModpackCheck,
  resolveLaunchBlock,
  shouldCheckModpack,
} from "./launchPlan";
import {
  beginLaunchProgress,
  planLaunchStages,
  setLaunchStage,
} from "./launchProgress";
import { checkOrnitheGeneration } from "./ornitheGeneration";
import { checkJarUrlName } from "./jarUrlName";
import { launchMemoryShortfall } from "./launchMemory";
import { toTotalMemoryMb } from "@renderer/features/settings/memory";
import { prepareJavaForLaunch } from "@renderer/features/java/javaLaunch";
import { modpackActivityAtom } from "@renderer/features/modpack/modpackActivity";
import { downloadThenPlay } from "./downloadThenPlay";
import type { RunGameParams } from "./types";
import { ignoreFailure } from "@renderer/utilities/ignoreFailure";

const api = window.api;

let launchInFlight = false;

function markConsoleFailed(versionName: string, instance: number) {
  getDefaultStore().set(consolesAtom, (prev) => {
    const idx = prev.consoles.findIndex(
      (c) =>
        c.versionName === versionName &&
        c.instance === instance &&
        c.status === "running",
    );
    if (idx === -1) return prev;

    const next = [...prev.consoles];
    next[idx] = { ...next[idx], status: "error" };
    return { consoles: next };
  });
}

function dropConsole(versionName: string, instance: number) {
  getDefaultStore().set(consolesAtom, (prev) => ({
    consoles: prev.consoles.filter(
      (c) => c.versionName !== versionName || c.instance !== instance,
    ),
  }));
}

export async function runGame(params: RunGameParams): Promise<void> {
  const store = getDefaultStore();
  const { skipUpdate, version, instance, quick } = params;
  const t = i18n.t.bind(i18n);

  const launchVersion = version || store.get(selectedVersionAtom);
  const selectedAccount = store.get(accountAtom);
  const a0 = params.account ?? selectedAccount;
  const s0 = store.get(settingsAtom);
  const p0 = store.get(pathsAtom);

  const block = resolveLaunchBlock({
    installActive:
      store.get(installActiveAtom) ||
      Boolean(
        launchVersion &&
          store.get(modpackActivityAtom)[launchVersion.versionPath],
      ),
    hasVersion: !!launchVersion,
    hasAccount: !!a0,
    hasSettings: !!s0,
    hasPaths: !!p0?.launcher && !!p0?.minecraft,
    isInstalled: launchVersion ? launchVersion.hasManifest : undefined,
  });

  if (block) {
    uiJournal.info("launch", "launch blocked", {
      versionName: launchVersion?.version.name,
      block,
    });
    if (block.kind === "download" && launchVersion && a0 && s0) {
      await downloadThenPlay({
        version: launchVersion,
        account: a0,
        settings: s0,
        play: () => runGame({ ...params, version: launchVersion }),
      });
      return;
    }
    if (block.kind === "busy") toast.warning(t(block.messageKey));
    else if (block.kind === "error")
      showErrorToast(t(block.titleKey), { description: t(block.hintKey) });
    return;
  }

  if (!launchVersion || !a0 || !s0) return;
  if (!checkJarUrlName(launchVersion)) return;

  const _instance =
    instance ??
    nextInstanceNumber(
      store.get(consolesAtom).consoles,
      launchVersion.version.name,
    );

  let account = a0;
  let currentAccounts = store.get(accountsAtom);
  const ad = params.account
    ? decodeAccountToken(params.account.accessToken)
    : store.get(authDataAtom);
  let runtimeAuthData = ad;

  const setAccounts = (next: typeof currentAccounts) =>
    store.set(accountsAtom, next);
  const setSelectedAccount = (next: typeof account) => {
    if (!params.account) store.set(accountAtom, next);
  };

  const resumeParams = (): RunGameParams => ({
    ...params,
    version: launchVersion,
    instance: _instance,
    ...(params.account ? { account } : {}),
  });

  if (launchInFlight) {
    uiJournal.info("launch", "ignored: another launch is in progress", {
      versionName: launchVersion.version.name,
    });
    return;
  }
  launchInFlight = true;
  store.set(isRunningAtom, true);

  const checksModpack = shouldCheckModpack({
    skipUpdate: skipUpdate || isBisectActive(launchVersion.versionPath),
    shareCode: launchVersion.version.shareCode,
    downloadedVersion: launchVersion.version.downloadedVersion,
    isNetwork: store.get(networkAtom),
  });
  beginLaunchProgress({
    versionName: launchVersion.version.name,
    instance: _instance,
    plan: planLaunchStages({
      checksAccount: Boolean(ad) && a0.type !== "plain",
      checksModpack,
      modded: launchVersion.version.loader?.name !== "vanilla",
    }),
  });

  if (!skipUpdate && !params.skipMemoryCheck) playSound("launch");

  const startedAt = Date.now();
  const since = () => Date.now() - startedAt;
  uiJournal.info("launch", "play pressed", {
    versionName: launchVersion.version.name,
    instance: _instance,
    minecraft: launchVersion.version.version?.id,
    loader: launchVersion.version.loader?.name,
    accountType: a0.type,
    nickname: a0.nickname,
    skipUpdate: Boolean(skipUpdate),
    quick,
    shareCode: launchVersion.version.shareCode,
  });

  try {
    if (ad && account.type !== "plain") {
      const refreshed = await ensureAccountSession({
        accounts: currentAccounts,
        authData: ad,
        selectedAccount: account,
        setAccounts,
        setSelectedAccount,
        keepSessionOnOutage: true,
      });

      account = refreshed.account;
      currentAccounts = refreshed.accounts;
      uiJournal.info("launch", "account session checked", {
        refreshed: refreshed.refreshed,
        stale: refreshed.stale,
        ms: since(),
      });

      if (refreshed.stale) {
        const providerDown = refreshed.stale === "providerDown";
        toast.warning(
          t(
            providerDown
              ? "accounts.staleSession.providerDown"
              : "accounts.staleSession.serviceDown",
          ),
          {
            subject: providerDown ? t(`accounts.${account.type}`) : undefined,
            description: t("accounts.staleSession.hint"),
          },
        );
      }

      if (refreshed.refreshed && account.accessToken) {
        runtimeAuthData = readUnverifiedJwtPayload<IAuth>(account.accessToken);
      }
    }

    if (checksModpack && launchVersion.version.shareCode) {
      setLaunchStage("modpack");
      const serversPath = await api.path.join(
        p0.minecraft,
        "versions",
        launchVersion.version.name,
        "servers.dat",
      );

      let serversLocal: IServer[] = [];
      if (await api.fs.pathExists(serversPath)) {
        serversLocal = await api.servers.read(serversPath);
        store.set(launchServersAtom, serversLocal);
      }

      const modpackData = await api.backend.getModpack(
        account.accessToken || "",
        launchVersion.version.shareCode,
      );
      uiJournal.info("launch", "modpack update check", {
        status: modpackData?.status,
        found: Boolean(modpackData?.data),
        ms: since(),
      });

      const outcome = readModpackCheck(modpackData);
      if (outcome === "failed") {
        const failure = consumeRecentFailure({
          channels: ["backend:getModpack"],
        });
        uiJournal.warn("launch", "modpack update check failed", {
          status: modpackData?.status,
          cause: failure?.cause,
          code: failure?.code,
          ms: since(),
        });
        store.set(launchCheckFailedAtom, {
          params: resumeParams(),
          failure,
        });
        store.set(isRunningAtom, false);
        return;
      }

      if (outcome === "unpublished") {
        launchVersion.version.shareCode = undefined;
        launchVersion.version.downloadedVersion = false;
        await launchVersion.save();
      } else if (modpackData.data) {
        await adoptCanonicalShareCode(launchVersion, modpackData.data);

        const diff = await checkDiffenceUpdateData(
          {
            mods: launchVersion.version.loader.mods,
            servers: serversLocal,
            version: launchVersion.version,
            runArguments: launchVersion.version.runArguments || {
              jvm: "",
              game: "",
            },
            versionPath: launchVersion.versionPath,
            logo: launchVersion.version.image || "",
            quickServer: launchVersion.version.quickServer || "",
          },
          account.accessToken || "",
          modpackData.data,
        );

        if (diff) {
          uiJournal.info("launch", "modpack update offered, waiting for the player");
          store.set(
            launchUpdateDiffAtom,
            diffModpackProjects(
              launchVersion.version.loader.mods,
              modpackData.data.conf.loader.mods,
            ),
          );
          store.set(
            launchUpdateRemoteServersAtom,
            (modpackData.data.conf.servers || []).map(
              (server) => server.ip || "",
            ),
          );
          store.set(pendingLaunchAtom, resumeParams());
          store.set(selectedVersionAtom, launchVersion);
          store.set(launchUpdateOpenAtom, true);
          store.set(isRunningAtom, false);
          return;
        }
      }
    }

    setLaunchStage("prepare");
    const authlibResult = await launchVersion.ensureAuthlib(account);
    if (!authlibResult.ok) {
      uiJournal.warn("launch", "authlib-injector unavailable", {
        reason: authlibResult.reason,
        ms: since(),
      });
      const downloadFailed = authlibResult.reason === "download_failed";
      toast.error(
        t(
          downloadFailed
            ? "app.authlibDownloadFailed"
            : "app.authlibUnavailable",
        ),
        {
          description: t(
            downloadFailed
              ? "app.authlibDownloadFailedHint"
              : "app.authlibUnavailableHint",
          ),
        },
      );
      store.set(isRunningAtom, false);
      return;
    }

    if (!(await prepareJavaForLaunch(launchVersion))) {
      store.set(isRunningAtom, false);
      return;
    }

    const generationReady = await checkOrnitheGeneration(launchVersion, () =>
      void runGame({ ...resumeParams(), skipUpdate: true }),
    );
    if (!generationReady) {
      store.set(isRunningAtom, false);
      return;
    }

    const launchSettings = resolveInstanceSettings(
      s0,
      launchVersion.version.overrides,
    );
    if (!params.skipMemoryCheck) {
      const [availableBytes, totalBytes] = await Promise.all([
        api.os.availableMemory().catch(ignoreFailure),
        api.os.totalmem().catch(ignoreFailure),
      ]);
      const shortfall = launchMemoryShortfall({
        allocatedMb: launchSettings.xmx,
        availableBytes: availableBytes ?? null,
        totalMb: toTotalMemoryMb(totalBytes ?? 0),
      });
      if (shortfall) {
        uiJournal.warn("launch", "free memory is below the allocation", {
          ...shortfall,
          ms: since(),
        });
        store.set(launchMemoryWarningAtom, {
          params: { ...resumeParams(), skipUpdate: true },
          shortfall,
        });
        store.set(isRunningAtom, false);
        return;
      }
    }

    launchVersion.version.lastLaunch = new Date();
    const trackStatistics = isOwnInstance(launchVersion.version, account);

    store.set(consolesAtom, (prev) => {
      const idx = prev.consoles.findIndex(
        (c) =>
          c.versionName == launchVersion.version.name && c.instance == _instance,
      );

      if (idx !== -1) {
        const next = [...prev.consoles];
        next[idx] = {
          ...next[idx],
          status: "running",
          startTime: Date.now(),
          trackStatistics,
          account: accountIdentity(account),
          messages: [],
        };
        return { consoles: next };
      }

      const newConsole: IConsole = {
        versionName: launchVersion.version.name || "",
        status: "running",
        instance: _instance,
        startTime: Date.now(),
        trackStatistics,
        account: accountIdentity(account),
        messages: [],
      };

      return { consoles: [...prev.consoles, newConsole] };
    });

    uiJournal.info("launch", "asking main process to start the game", {
      ms: since(),
    });
    const started = await launchVersion.run(
      account,
      launchSettings,
      runtimeAuthData,
      _instance,
      quick,
    );
    if (isWorldBusyRefusal(started)) {
      uiJournal.info("launch", "launch refused while a world is being changed", {
        ms: since(),
      });
      toast.warning(t("versions.worldBusy"), {
        description: t("versions.worldBusyHint"),
      });
      dropConsole(launchVersion.version.name, _instance);
      store.set(isRunningAtom, false);
      return;
    }
    if (isLaunchRefusal(started)) {
      uiJournal.warn("launch", "pre-launch command refused the launch", {
        exitCode: started.exitCode,
        timedOut: started.timedOut,
        ms: since(),
      });
      showErrorToast(t("launchHooks.preLaunchFailed"), {
        description: started.timedOut
          ? t("launchHooks.preLaunchTimedOut")
          : t("launchHooks.preLaunchExitCode", {
              code: started.exitCode ?? "?",
            }),
        details: started.output || undefined,
      });
      markConsoleFailed(launchVersion.version.name, _instance);
      store.set(isRunningAtom, false);
      return;
    }
    uiJournal.info("launch", started ? "game process started" : "game process did not start", {
      ms: since(),
    });
    if (!started) throw new Error("Game process did not start");
    setLaunchStage("java");

    const nextPresence = {
      versionName: launchVersion.version.name,
      versionCode: launchVersion.version.shareCode || "",
      serverAddress: "",
    };

    store.set(ownPresenceAtom, nextPresence);
    store.get(friendSocketAtom)?.emit("friendUpdate", nextPresence);

    await launchVersion.save();
    await api.accounts.save(
      currentAccounts,
      accountIdentity(
        params.account ? (store.get(accountAtom) ?? account) : account,
      ),
    );
  } catch (err) {
    console.error(err);
    uiJournal.failure("launch", "launch failed", err, {
      versionName: launchVersion.version.name,
      ms: since(),
    });
    if (isAccountSessionRefreshError(err)) {
      // The way out is signing in again, so that is the button: with only
      // «Copy» a player pressed Play eight times over (GRB-N13S-61KF).
      showErrorToast(t("accounts.sessionExpired"), {
        action: { label: t("accounts.signInAgain"), onClick: openAccounts },
      });
    } else {
      showFailureToast(t("app.startupError"), err);
    }
    markConsoleFailed(launchVersion.version.name, _instance);
    store.set(isRunningAtom, false);
  } finally {
    launchInFlight = false;
  }
}
