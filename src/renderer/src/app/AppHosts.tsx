import { Onboarding } from "@renderer/components/Onboarding";
import { LauncherImportOffer } from "@renderer/features/launcherImport/LauncherImportOffer";
import { WebLoginPrompt } from "@renderer/components/Modals/WebLoginPrompt";
import { AchievementsHost } from "./hosts/AchievementsHost";
import { PackSessionsHost } from "./hosts/PackSessionsHost";
import { BlockedUsersHost } from "./hosts/BlockedUsersHost";
import { BootstrapHost } from "./hosts/BootstrapHost";
import { ConnectivityHost } from "./hosts/ConnectivityHost";
import { ConsoleHost } from "./hosts/ConsoleHost";
import { CrashHost } from "./hosts/CrashHost";
import { DeepLinkHost } from "./hosts/DeepLinkHost";
import { FileDropHost } from "./hosts/FileDropHost";
import { UiSoundHost } from "./hosts/UiSoundHost";
import { FriendsEventsHost } from "./hosts/FriendsEventsHost";
import { FriendsSocketHost } from "./hosts/FriendsSocketHost";
import { FriendWatchHost } from "./hosts/FriendWatchHost";
import { GameInviteHost } from "./hosts/GameInviteHost";
import { InstallHost } from "./hosts/InstallHost";
import { LaunchHost } from "./hosts/LaunchHost";
import { PortHost } from "./hosts/PortHost";
import { CatalogInstallHost } from "./hosts/CatalogInstallHost";
import { InstanceDeleteHost } from "./hosts/InstanceDeleteHost";
import { PresenceHost } from "./hosts/PresenceHost";
import { RpcHost } from "./hosts/RpcHost";
import { ServerRunStateHost } from "./hosts/ServerRunStateHost";
import { ShareHost } from "./hosts/ShareHost";
import { SystemEventsHost } from "./hosts/SystemEventsHost";
import { UnsavedCloseHost } from "./hosts/UnsavedCloseHost";
import { CloseChoiceHost } from "./hosts/CloseChoiceHost";
import { UsageStatsHost } from "./hosts/UsageStatsHost";
import { AccountSyncHost } from "./hosts/AccountSyncHost";
import { VoiceCallHost } from "./hosts/VoiceCallHost";
import { VoiceOverlayHost } from "./hosts/VoiceOverlayHost";
import { CompanionHost } from "@renderer/features/companion/CompanionHost";
import { WhatsNewHost } from "./hosts/WhatsNewHost";
import { ThemeHost } from "./hosts/ThemeHost";
import { UiScaleHost } from "./hosts/UiScaleHost";
import { AppearanceHost } from "./hosts/AppearanceHost";
import { StartScreenHost } from "./hosts/StartScreenHost";
import { SeasonalHost } from "./hosts/SeasonalHost";
import { TrayHost } from "./hosts/TrayHost";
import { AppUpdateHost } from "./hosts/AppUpdateHost";
import { PortableUpdateHost } from "./hosts/PortableUpdateHost";
import { SupportHost } from "./hosts/SupportHost";
import { StreamerModeHost } from "./hosts/StreamerModeHost";
import { DataMoveHost } from "./hosts/DataMoveHost";
import { GamepadHost } from "./hosts/GamepadHost";
import { BigModeHost } from "@renderer/features/bigMode/BigModeHost";
import { BisectHost } from "@renderer/features/bisect/BisectHost";
import { ModpackInfectedHost } from "@renderer/features/security/ModpackInfectedHost";

export function AppHosts() {
  return (
    <>
      <BootstrapHost />
      <StreamerModeHost />
      <ThemeHost />
      <UiScaleHost />
      <GamepadHost />
      <BigModeHost />
      <AppearanceHost />
      <SeasonalHost />
      <AppUpdateHost />
      <PortableUpdateHost />
      <TrayHost />
      <LaunchHost />
      <ConsoleHost />
      <InstallHost />
      <ConnectivityHost />
      <RpcHost />
      <ServerRunStateHost />
      <ShareHost />
      <PresenceHost />
      <FriendsSocketHost />
      <FriendsEventsHost />
      <BlockedUsersHost />
      <FriendWatchHost />
      <VoiceCallHost />
      <VoiceOverlayHost />
      <CompanionHost />
      <GameInviteHost />
      <CrashHost />
      <SupportHost />
      <AchievementsHost />
      <PackSessionsHost />
      <SystemEventsHost />
      <DeepLinkHost />
      <StartScreenHost />
      <BisectHost />
      <ModpackInfectedHost />
      <FileDropHost />
      <UiSoundHost />
      <UnsavedCloseHost />
      <CloseChoiceHost />
      <UsageStatsHost />
      <AccountSyncHost />
      <PortHost />
      <CatalogInstallHost />
      <InstanceDeleteHost />
      <DataMoveHost />
      <LauncherImportOffer />
      <Onboarding />
      <WhatsNewHost />
      <WebLoginPrompt />
    </>
  );
}
