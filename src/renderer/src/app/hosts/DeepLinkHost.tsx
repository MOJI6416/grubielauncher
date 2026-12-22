import { useEffect, useRef, useState } from "react";
import { Confirmation } from "@renderer/components/Modals/Confirmation";
import { getDefaultStore, useAtomValue, useSetAtom } from "jotai";
import { useTranslation } from "react-i18next";
import { toast } from "@renderer/utilities/toast";
import { LazyNewInstanceScreen } from "@renderer/screens/lazyScreens";
import { incomingInvitesAtom } from "@renderer/features/friends/gameInvite";
import { loadGroups } from "@renderer/features/friends/groups";
import { openNewInstance } from "@renderer/features/instances/newInstance";
import { openCatalogInstall } from "@renderer/features/catalogInstall/catalogInstallStore";
import {
  PendingDeepLaunch,
  resolveDeepLaunch,
} from "@renderer/features/launch/deepLaunch";
import { runGame } from "@renderer/features/launch/runGame";
import { resolveDeepLink } from "@renderer/navigation/deepLinkRoutes";
import { galleryFocusAtom } from "@renderer/features/theme/gallery";
import { navigate } from "@renderer/navigation/navigate";
import {
  accountAtom,
  pendingFriendRequestAtom,
  pendingSkinDeepLinkAtom,
  pendingWebLoginAtom,
  versionsAtom,
  versionsLoadedAtom,
} from "@renderer/stores/atoms";
import { reportIpcFailure, showFailureToast } from "@renderer/utilities/failures";
import { reportGroupJoinFailure } from "@renderer/utilities/groupJoin";
import { useLatestRef } from "@renderer/utilities/useLatestRef";
import type { LauncherDeepLink } from "@/types/DeepLink";
import { countFeature } from "@renderer/features/usage/usage";
import { Provider } from "@/types/ModManager";

const api = window.api;

const NOTICE_HINTS: Record<string, string> = {
  "manageSkins.deepLinkNoAccount": "manageSkins.deepLinkNoAccountHint",
  "manageSkins.deepLinkPlain": "manageSkins.deepLinkPlainHint",
  "manageSkins.deepLinkElyby": "manageSkins.deepLinkElybyHint",
  "manageSkins.deepLinkLittleskin": "manageSkins.deepLinkLittleskinHint",
  "manageSkins.deepLinkYggdrasil": "manageSkins.deepLinkYggdrasilHint",
  "friends.deepLinkNoAccount": "friends.deepLinkNoAccountHint",
};

export function DeepLinkHost() {
  const { t } = useTranslation();
  const tRef = useLatestRef(t);
  const versions = useAtomValue(versionsAtom);
  const versionsLoaded = useAtomValue(versionsLoadedAtom);
  const setPendingSkinDeepLink = useSetAtom(pendingSkinDeepLinkAtom);
  const setPendingWebLogin = useSetAtom(pendingWebLoginAtom);
  const setPendingFriendRequest = useSetAtom(pendingFriendRequestAtom);
  const pendingRef = useRef<PendingDeepLaunch | null>(null);
  const [launchToConfirm, setLaunchToConfirm] =
    useState<PendingDeepLaunch | null>(null);
  const queuedLinksRef = useRef<LauncherDeepLink[]>([]);
  const isBootstrappedRef = useRef(false);

  const tryDeepLaunchRef = useRef(() => {});
  tryDeepLaunchRef.current = () => {
    const decision = resolveDeepLaunch(
      pendingRef.current,
      versions,
      versionsLoaded,
    );

    if (decision.kind === "wait") return;

    pendingRef.current = null;

    if (decision.kind === "launch") {
      countFeature("launch.shortcut");
      void runGame({
        version: decision.version,
        instance: decision.instance,
        quick: decision.quick,
      });
      return;
    }

    toast.error(tRef.current("versions.launchNotFound"));
  };

  useEffect(() => {
    tryDeepLaunchRef.current();
  }, [versions, versionsLoaded]);

  const handleDeepLinkRef = useRef<
    (payload: LauncherDeepLink) => Promise<void>
  >(async () => {});

  useEffect(() => {
    if (!versionsLoaded) return;

    isBootstrappedRef.current = true;
    const queued = queuedLinksRef.current.splice(0);
    queued.forEach((payload) => void handleDeepLinkRef.current(payload));
  }, [versionsLoaded]);

  useEffect(() => {
    handleDeepLinkRef.current = async (payload) => {
      const linkAccount = getDefaultStore().get(accountAtom);
      const intent = resolveDeepLink(payload, {
        hasAccount: !!linkAccount,
        accountType: linkAccount?.type ?? null,
        hasAccessToken: !!linkAccount?.accessToken,
      });

      if (intent.kind !== "pack") void api.other.restoreWindow();

      if (intent.kind === "notice") {
        const message = tRef.current(intent.messageKey);
        const hintKey = NOTICE_HINTS[intent.messageKey];
        const description = hintKey ? tRef.current(hintKey) : undefined;
        if (intent.level === "error") toast.error(message, { description });
        else toast.info(message, { description });
        return;
      }

      if (intent.kind === "launch") {
        const launch: PendingDeepLaunch = {
          versionName: intent.versionName,
          instance: intent.instance,
          world: intent.world,
          server: intent.server,
        };
        if (intent.confirm) {
          setLaunchToConfirm(launch);
          return;
        }
        pendingRef.current = launch;
        tryDeepLaunchRef.current();
        return;
      }

      if (intent.kind === "groupJoin") {
        countFeature("links.group");
        const token = linkAccount?.accessToken ?? "";
        const group = await api.backend.groupJoinByCode(token, intent.code);
        if (!group || typeof group === "string") {
          reportGroupJoinFailure(group ?? null, tRef.current);
          return;
        }

        toast.success(tRef.current("groups.joined"), { subject: group.name });
        void loadGroups();
        return;
      }

      if (intent.kind === "skin") {
        countFeature("links.skin");
        setPendingSkinDeepLink(intent.skinId);
        return;
      }

      if (intent.kind === "theme") {
        countFeature("links.theme");
        getDefaultStore().set(galleryFocusAtom, intent.themeId);
        navigate({ name: "settings", section: "appearance", view: "gallery" });
        return;
      }

      if (intent.kind === "webLogin") {
        countFeature("links.webLogin");
        setPendingWebLogin(intent.requestId);
        return;
      }

      if (intent.kind === "catalog") {
        countFeature(
          intent.link.provider === Provider.CURSEFORGE
            ? "links.curseforge"
            : "links.modrinth",
        );
        openCatalogInstall({ kind: "link", link: intent.link });
        return;
      }

      if (intent.kind === "friendRequest") {
        countFeature("links.friend");
        setPendingFriendRequest(intent.userId);
        navigate({ name: "people", section: "requests" });
        return;
      }

      countFeature("links.pack");
      try {
        await LazyNewInstanceScreen.preload();

        const modpackData = await api.backend.getModpack(
          linkAccount?.accessToken || "",
          intent.shareCode,
        );

        if (!modpackData.data) {
          if (
            !reportIpcFailure(tRef.current("addVersion.fromServer.loadError"), [
              "backend:getModpack",
            ])
          ) {
            toast.error(tRef.current("addVersion.fromServer.notFound"));
          }
          return;
        }

        openNewInstance({ modpack: modpackData.data });
        getDefaultStore().set(incomingInvitesAtom, []);
        void api.other.restoreWindow();
      } catch (error) {
        console.error(error);
        showFailureToast(
          tRef.current("addVersion.fromServer.loadError"),
          error,
        );
      }
    };

    return api.events.onDeepLink((payload) => {
      if (!isBootstrappedRef.current) {
        queuedLinksRef.current.push(payload);
        return;
      }

      void handleDeepLinkRef.current(payload);
    });
  }, [
    setPendingFriendRequest,
    setPendingSkinDeepLink,
    setPendingWebLogin,
    tRef,
  ]);

  if (!launchToConfirm) return null;

  const closeLaunchConfirm = () => setLaunchToConfirm(null);

  return (
    <Confirmation
      onClose={closeLaunchConfirm}
      title={t("deepLinkLaunch.title")}
      content={[
        {
          text: t("deepLinkLaunch.body", {
            instance: launchToConfirm.versionName,
            server: launchToConfirm.server ?? "",
          }),
        },
        { text: t("deepLinkLaunch.hint") },
      ]}
      buttons={[
        { text: t("common.cancel"), onClick: closeLaunchConfirm },
        {
          text: t("deepLinkLaunch.confirm"),
          color: "warning",
          onClick: () => {
            pendingRef.current = launchToConfirm;
            setLaunchToConfirm(null);
            tryDeepLaunchRef.current();
          },
        },
      ]}
    />
  );
}
