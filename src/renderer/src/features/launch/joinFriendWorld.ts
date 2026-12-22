import { getDefaultStore } from "jotai";
import { splitFirstSentence, toast } from "@renderer/utilities/toast";
import i18n from "@renderer/i18n";
import { IServer } from "@/types/ServersList";
import type { ShareStateError } from "@/types/Share";
import {
  accountAtom,
  consolesAtom,
  selectedVersionAtom,
  settingsAtom,
  versionsAtom,
} from "@renderer/stores/atoms";
import { openNewInstance } from "@renderer/features/instances/newInstance";
import { showErrorToast } from "@renderer/utilities/errorToast";
import { ignoreFailure } from "@renderer/utilities/ignoreFailure";
import {
  showFailureToast,
  reportIpcFailure,
} from "@renderer/utilities/failures";
import {
  getShareErrorDetails,
  getShareErrorText,
} from "@renderer/utilities/share";
import {
  applyBlockedModFilePaths,
  checkBlockedMods,
} from "@renderer/utilities/blockedMods";
import { refreshActiveFriendShares } from "@renderer/utilities/friendShares";
import { preload } from "@renderer/utilities/lazyPreload";
import {
  reportShareSyncInterruption,
  syncShare,
} from "@renderer/utilities/version";
import { supportsQuickPlayMultiplayer } from "@renderer/utilities/versionPure";
import { Mods } from "@renderer/classes/Mods";
import {
  blockedModsAtom,
  blockedModsOpenAtom,
  blockedModsResumeAtom,
} from "./atoms";
import { LazyBlockedMods } from "./lazyDialogs";
import { readInstanceServers } from "@renderer/features/instances/instanceServers";
import {
  adoptCanonicalShareCode,
  findInstanceForPack,
} from "@renderer/features/instances/shareIdentity";
import { keepOwnServers } from "./joinServers";
import { isInstanceRunning } from "./launchPlan";
import { runGame } from "./runGame";
import type { JoinFriendWorldParams, JoinOutcome } from "./types";
import { countFeature } from "@renderer/features/usage/usage";

const api = window.api;

let joinInFlight = false;
let pendingJoin: JoinFriendWorldParams | null = null;

async function restoreOwnServers(
  versionPath: string,
  before: IServer[],
): Promise<boolean> {
  if (before.length === 0) return true;

  const synced = await readInstanceServers(versionPath);
  if (!synced) return false;

  const kept = keepOwnServers(before, synced);
  if (kept.length === 0) return true;

  const serversPath = await api.path.join(versionPath, "servers.dat");
  return await api.servers.write([...synced, ...kept], serversPath);
}

async function isWorldClosed(slug: string): Promise<boolean> {
  const shares = await refreshActiveFriendShares().catch(ignoreFailure);
  return Array.isArray(shares) && !shares.some((share) => share.slug === slug);
}

export async function joinFriendWorld(
  params: JoinFriendWorldParams,
): Promise<JoinOutcome> {
  if (joinInFlight) {
    toast.info(i18n.t("friends.joinFlow.busy"));
    return "busy";
  }

  const store = getDefaultStore();
  const account = store.get(accountAtom);
  const s0 = store.get(settingsAtom);
  const t0 = i18n.t.bind(i18n);

  if (!params.versionCode) {
    toast.warning(t0("friends.joinFlow.notPublished"), {
      subject: params.hostNickname,
      description: t0("friends.joinFlow.notPublishedHint"),
    });
    return "unfinished";
  }

  joinInFlight = true;
  const toastId = toast.progress(t0("friends.joinFlow.connecting"), {
    subject: params.hostNickname,
  });

  let ownServers: IServer[] = [];

  const reportShareFailure = (error?: ShareStateError) => {
    const { head, tail } = splitFirstSentence(getShareErrorText(t0, error));
    showErrorToast(head, {
      details:
        [tail, getShareErrorDetails(t0, error)].filter(Boolean).join("\n") ||
        undefined,
      id: toastId,
    });
  };

  try {
    const modpackData = await api.backend.getModpack(
      account?.accessToken || "",
      params.versionCode,
    );

    let version =
      (modpackData.data
        ? findInstanceForPack(store.get(versionsAtom), modpackData.data)
        : undefined) ??
      store
        .get(versionsAtom)
        .find((v) => v.version.shareCode === params.versionCode);

    if (version && modpackData.data) {
      await adoptCanonicalShareCode(version, modpackData.data);
    }

    const needsDownload =
      !version ||
      (version.version.downloadedVersion &&
        (modpackData.data?.build ?? 0) > (version.version.build ?? 0));
    if (params.slug && needsDownload && (await isWorldClosed(params.slug))) {
      reportShareFailure({
        code: "join_share_not_found",
        message: "Active share session was not found",
      });
      return "not_found";
    }

    if (!version) {
      if (!modpackData.data) {
        if (
          !reportIpcFailure(
            t0("addVersion.fromServer.loadError"),
            ["backend:getModpack"],
            { toastId },
          )
        ) {
          toast.error(t0("friends.joinFlow.packNotFound"), {
            id: toastId,
            subject: params.hostNickname,
          });
        }
        return "unfinished";
      }

      pendingJoin = params;
      openNewInstance({
        modpack: modpackData.data,
        onSuccess: () => {
          const queued = pendingJoin;
          pendingJoin = null;
          if (!queued) return;
          setTimeout(() => {
            void joinFriendWorld(queued);
          }, 400);
        },
      });
      toast.info(t0("friends.joinFlow.installFirst"), {
        id: toastId,
        description: t0("friends.joinFlow.continuesHint"),
      });
      return "unfinished";
    }

    if (
      version.version.downloadedVersion &&
      modpackData.data &&
      (modpackData.data.build ?? 0) > (version.version.build ?? 0)
    ) {
      toast.progress(t0("friends.joinFlow.syncing"), {
        id: toastId,
        subject: version.version.name,
      });

      const localServers = await readInstanceServers(version.versionPath);
      const serversLocal = localServers ?? [];
      ownServers = serversLocal;

      version = await syncShare(
        version,
        serversLocal,
        s0,
        account?.accessToken || "",
        modpackData.data,
        account,
      );

      const restored = await restoreOwnServers(version.versionPath, ownServers);
      if (!restored || localServers === null) {
        showFailureToast(t0("friends.joinFlow.ownServersLost"), undefined, {
          channels: ["servers:write", "servers:read"],
          fallbackDescription: t0("friends.joinFlow.ownServersLostHint"),
        });
      }

      const { blockedMods: bMods, mods: resolvedMods } = await checkBlockedMods(
        version.version.loader.mods,
        version.versionPath,
      );
      version.version.loader.mods = resolvedMods;
      if (bMods.length > 0) {
        const target = version;
        preload(LazyBlockedMods.preload);
        store.set(blockedModsAtom, bMods);
        store.set(blockedModsResumeAtom, {
          run: async (resolved) => {
            if (!resolved) {
              toast.info(t0("friends.joinFlow.blockedCancelled"), {
                description: t0("friends.joinFlow.blockedCancelledHint"),
              });
              return;
            }

            if (applyBlockedModFilePaths(target.version.loader.mods, resolved)) {
              await target.save();
            }

            await new Mods(s0, target.version).check();
            await joinFriendWorld(params);
          },
        });
        store.set(blockedModsOpenAtom, true);
        toast.warning(t0("friends.joinFlow.blockedMods"), {
          id: toastId,
          description: t0("friends.joinFlow.continuesHint"),
        });
        return "unfinished";
      }
    }

    let address = params.address;
    if (params.slug) {
      const result = await api.share.connectToFriendShare(params.slug);
      if (!result.ok || !result.data) {
        reportShareFailure(result.error);
        return result.error?.code === "join_share_not_found"
          ? "not_found"
          : "unfinished";
      }

      address = result.data.connectHost;
      const link = await api.share
        .openGuestLink({
          slug: params.slug,
          connectHost: address,
          hostUserId: params.hostUserId,
        })
        .catch(ignoreFailure);
      if (link?.address) address = link.address;
      countFeature(
        link?.transport === "direct"
          ? "share.direct"
          : link?.transport === "turn"
            ? "share.turn"
            : "share.relay",
      );
    }

    if (!address) {
      toast.error(t0("friends.friendNoJoinTarget"), {
        id: toastId,
        subject: params.hostNickname,
        description: t0("friends.friendNoJoinTargetHint"),
      });
      return "not_found";
    }
    countFeature(params.slug ? "share.join" : "friends.joinServer");

    store.set(selectedVersionAtom, version);

    const quickPlaySupported =
      version.isQuickPlayMultiplayer ||
      supportsQuickPlayMultiplayer(version.version.version.id);
    const instanceRunning = isInstanceRunning(
      store.get(consolesAtom).consoles,
      version.version.name,
    );

    const placeKind = params.slug ? "world" : "server";
    const placeName = params.slug
      ? t0("friends.joinFlow.serverEntryName", { nickname: params.hostNickname })
      : address;

    const writeServerEntry = async () => {
      const serversLocal = await readInstanceServers(version!.versionPath);
      if (!serversLocal) return false;

      const serversPath = await api.path.join(
        version!.versionPath,
        "servers.dat",
      );
      const entryName = t0("friends.joinFlow.serverEntryName", {
        nickname: params.hostNickname,
      });
      const nextServers: IServer[] = [
        { name: entryName, ip: address!, acceptTextures: null },
        ...serversLocal.filter(
          (server) =>
            server.ip !== address &&
            server.name !== entryName &&
            !(params.slug && server.ip.includes(params.slug)),
        ),
      ];

      return await api.servers.write(nextServers, serversPath);
    };

    const reportServerEntryFailure = () => {
      showFailureToast(t0("friends.joinFlow.serverEntryFailed"), undefined, {
        channels: ["servers:write", "servers:read"],
        toastId,
        subject: address,
        fallbackDescription: t0("friends.joinFlow.serverEntryFailedHint"),
      });
    };

    if (instanceRunning) {
      if (!(await writeServerEntry())) {
        reportServerEntryFailure();
        return "unfinished";
      }

      const running = store
        .get(consolesAtom)
        .consoles.find(
          (entry) =>
            entry.versionName === version!.version.name &&
            entry.status === "running",
        );
      const joinedInGame = running
        ? await api.companion
            .connect(
              running.versionName,
              running.instance,
              address,
              placeName,
              placeKind,
            )
            .catch(ignoreFailure)
        : false;
      if (joinedInGame) {
        toast.success(t0("companion.joining"), {
          id: toastId,
          subject: params.hostNickname,
        });
        return "joined";
      }

      toast.success(t0("friends.joinFlow.alreadyRunning"), {
        id: toastId,
        description: t0("friends.joinFlow.openMultiplayerHint"),
      });
      return "unfinished";
    }

    await api.companion
      .expectPlace(version.version.name, address, placeName, placeKind)
      .catch(ignoreFailure);

    if (quickPlaySupported) {
      toast.success(t0("friends.joinFlow.launching"), {
        id: toastId,
        subject: params.hostNickname,
        description: t0("friends.joinFlow.launchingHint"),
      });
      await runGame({
        version,
        skipUpdate: true,
        quick: { multiplayer: address },
      });
      return "joined";
    }

    if (await writeServerEntry()) {
      toast.success(t0("friends.joinFlow.addedToServers"), {
        id: toastId,
        subject: params.hostNickname,
        description: t0("friends.joinFlow.openMultiplayerHint"),
      });
    } else {
      reportServerEntryFailure();
    }

    await runGame({ version, skipUpdate: true });
    return "joined";
  } catch (error) {
    console.error("[joinFriendWorld] failed:", error);
    if (!reportShareSyncInterruption(error)) {
      showFailureToast(i18n.t("friends.joinFlow.failed"), error, {
        toastId,
        subject: params.hostNickname,
      });
    } else {
      toast.dismiss(toastId);
    }
    return "unfinished";
  } finally {
    joinInFlight = false;
  }
}
