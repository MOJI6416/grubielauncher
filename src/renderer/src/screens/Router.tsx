import { type ReactNode, Suspense, useEffect, useState } from "react";
import { useAtom, useAtomValue } from "jotai";
import { useTranslation } from "react-i18next";
import { toast } from "@renderer/utilities/toast";
import { currentRouteAtom } from "@renderer/navigation/store";
import { screenKey } from "@renderer/navigation/routes";
import { isMorphing } from "@renderer/utilities/viewTransition";
import { cn } from "@/lib/utils";
import { navigate } from "@renderer/navigation/navigate";
import { isRouteAllowed, routeBlockReason } from "@renderer/navigation/access";
import {
  accountAtom,
  selectedVersionAtom,
  versionsAtom,
} from "@renderer/stores/atoms";
import { instanceSelectionSignatureAtom } from "@renderer/features/instances/atoms";
import { instanceKey } from "@renderer/features/instances/selectors";
import { selectInstance } from "@renderer/features/instances/selectInstance";
import {
  instanceMountKey,
  shouldReselectInstance,
} from "@renderer/features/instances/instanceSelection";
import { InstanceScreenSkeleton } from "@renderer/features/instances/InstanceScreenSkeleton";
import { NewsFeedSkeleton } from "@renderer/features/news/NewsFeedSkeleton";
import type {
  JoinFriendWorldParams,
  JoinOutcome,
  RunGameParams,
} from "@renderer/features/launch/types";
import { WardrobeSkeleton } from "@renderer/features/skins/WardrobeSkeleton";
import { ScreenshotsSkeleton } from "@renderer/features/screenshots/ScreenshotsSkeleton";
import { CatalogSkeleton } from "./catalog/CatalogSkeleton";
import { ChunkEditorSkeleton } from "./chunks/ChunkEditorSkeleton";
import { NewInstanceSkeleton } from "./instanceNew/NewInstanceSkeleton";
import { SettingsSkeleton } from "./settings/SettingsSkeleton";
import { PeopleSkeleton } from "./people/PeopleSkeleton";
import { AgentSkeleton } from "./agent/AgentSkeleton";
import {
  LazyAgentScreen,
  LazyCatalogScreen,
  LazyChunkEditorScreen,
  LazyInstanceScreen,
  LazyNewInstanceScreen,
  LazyNewsScreen,
  LazyPeopleScreen,
  LazyScreenshotsScreen,
  LazySettingsScreen,
  LazyWardrobeScreen,
} from "./lazyScreens";
import { HomeScreen } from "./home/HomeScreen";
import { ProfileScreen } from "./profile/ProfileScreen";
import { AccountsScreen } from "./accounts/AccountsScreen";

type RouterProps = {
  runGame: (params: RunGameParams) => Promise<void>;
  joinFriendWorld: (params: JoinFriendWorldParams) => Promise<JoinOutcome>;
  onShowWhatsNew: () => void;
};

function ScreenEnter({ children }: { children: ReactNode }) {
  const [animate] = useState(() => !isMorphing());

  return (
    <div className={cn("h-full min-h-0", animate && "screen-enter")}>
      {children}
    </div>
  );
}

export function Router(props: RouterProps) {
  const route = useAtomValue(currentRouteAtom);

  return (
    <ScreenEnter key={screenKey(route)}>
      <RouteScreen {...props} />
    </ScreenEnter>
  );
}

function RouteScreen({
  runGame,
  joinFriendWorld,
  onShowWhatsNew,
}: RouterProps) {
  const route = useAtomValue(currentRouteAtom);
  const [selectedVersion] = useAtom(selectedVersionAtom);
  const versions = useAtomValue(versionsAtom);
  const account = useAtomValue(accountAtom);
  const selectionSignature = useAtomValue(instanceSelectionSignatureAtom);
  const { t } = useTranslation();

  useEffect(() => {
    const blocked = routeBlockReason(route, {
      accountType: account?.type ?? null,
    });
    if (!blocked) return;

    navigate({ name: "home" }, { force: true, replace: true });
    toast.info(
      blocked === "noAccount"
        ? t("app.routeBlocked.noAccountTitle")
        : t("app.routeBlocked.offlineAccountTitle"),
    );
  }, [route, account, t]);

  useEffect(() => {
    if (route.name !== "instance") return;

    const target = versions.find(
      (version) => instanceKey(version) === route.id,
    );

    if (!target) {
      navigate({ name: "home" }, { force: true, replace: true });
      return;
    }

    const stale = shouldReselectInstance(
      {
        signature: selectionSignature,
        selectedKey: selectedVersion ? instanceKey(selectedVersion) : null,
      },
      route.id,
      account,
    );
    if (!stale) return;

    void selectInstance(target, account);
  }, [route, versions, selectedVersion, account, selectionSignature]);

  if (
    route.name === "instance" &&
    selectedVersion &&
    instanceKey(selectedVersion) === route.id
  ) {
    return (
      <Suspense
        fallback={
          <InstanceScreenSkeleton tab={route.tab} version={selectedVersion} />
        }
      >
        <LazyInstanceScreen
          key={instanceMountKey(selectedVersion)}
          runGame={runGame}
        />
      </Suspense>
    );
  }

  if (route.name === "chunks") {
    return (
      <Suspense fallback={<ChunkEditorSkeleton />}>
        <LazyChunkEditorScreen instanceId={route.id} folder={route.world} />
      </Suspense>
    );
  }

  if (route.name === "instance-new") {
    return (
      <Suspense fallback={<NewInstanceSkeleton />}>
        <LazyNewInstanceScreen />
      </Suspense>
    );
  }

  if (route.name === "settings") {
    return (
      <Suspense fallback={<SettingsSkeleton section={route.section} />}>
        <LazySettingsScreen
          section={route.section}
          view={route.view}
          onShowWhatsNew={onShowWhatsNew}
        />
      </Suspense>
    );
  }

  if (route.name === "people") {
    return (
      <Suspense
        fallback={
          <PeopleSkeleton section={route.section} peerId={route.peerId} />
        }
      >
        <LazyPeopleScreen runGame={runGame} joinFriendWorld={joinFriendWorld} />
      </Suspense>
    );
  }

  if (route.name === "news") {
    return (
      <Suspense fallback={<NewsFeedSkeleton />}>
        <LazyNewsScreen />
      </Suspense>
    );
  }

  if (
    route.name === "agent" &&
    isRouteAllowed(route, { accountType: account?.type ?? null })
  ) {
    return (
      <Suspense fallback={<AgentSkeleton view={route.view} />}>
        <LazyAgentScreen chatId={route.chatId} view={route.view} />
      </Suspense>
    );
  }

  if (route.name === "profile") {
    return <ProfileScreen userId={route.userId} tab={route.tab} />;
  }

  if (
    route.name === "wardrobe" &&
    isRouteAllowed(route, { accountType: account?.type ?? null })
  ) {
    return (
      <Suspense
        fallback={
          <WardrobeSkeleton
            mode={route.view === "catalog" ? "catalog" : "wardrobe"}
          />
        }
      >
        <LazyWardrobeScreen view={route.view} />
      </Suspense>
    );
  }

  if (route.name === "accounts") {
    return <AccountsScreen />;
  }

  if (route.name === "screenshots") {
    return (
      <Suspense fallback={<ScreenshotsSkeleton />}>
        <LazyScreenshotsScreen instance={route.instance} />
      </Suspense>
    );
  }

  if (route.name === "catalog") {
    return (
      <Suspense fallback={<CatalogSkeleton />}>
        <LazyCatalogScreen />
      </Suspense>
    );
  }

  return <HomeScreen runGame={runGame} />;
}
