import { useEffect, useState } from "react";
import { useAtomValue } from "jotai";
import { useTranslation } from "react-i18next";
import { Confirmation } from "@renderer/components/Modals/Confirmation";
import { cancelActiveInstall } from "@renderer/features/install/installActions";
import { installProgressAtom } from "@renderer/features/install/installUi";
import {
  isNavigationBlocked,
  subscribeNavigationBlockers,
} from "@renderer/navigation/guards";

const api = window.api;

type CloseReason = {
  game: boolean;
  unsaved: boolean;
  servers: boolean;
  install: boolean;
};

const COPY = {
  game: {
    title: "versions.closeGameQuestion",
    confirm: "versions.closeGameAndQuit",
  },
  servers: {
    title: "serverManager.closeQuestion",
    confirm: "serverManager.closeStopAndQuit",
  },
  install: {
    title: "taskCenter.closeQuestion",
    confirm: "taskCenter.closeStopAndQuit",
  },
  unsaved: {
    title: "versions.closeUnsavedQuestion",
    confirm: "versions.closeAnyway",
  },
} as const;

function mainReason(reason: CloseReason): keyof typeof COPY {
  if (reason.game) return "game";
  if (reason.servers) return "servers";
  return reason.install ? "install" : "unsaved";
}

export function UnsavedCloseHost() {
  const { t } = useTranslation();
  const [reason, setReason] = useState<CloseReason | null>(null);
  const progress = useAtomValue(installProgressAtom);

  useEffect(() => {
    const push = () => void api.other.setUnsavedGuard(isNavigationBlocked());

    push();

    return subscribeNavigationBlockers(push);
  }, []);

  useEffect(() => {
    return api.other.onCloseRequested((next) => setReason(next));
  }, []);

  if (!reason) return null;

  const main = mainReason(reason);
  const losses = [
    reason.game && t("versions.closeGameHint"),
    reason.servers && t("serverManager.closeHint"),
    reason.install &&
      (progress?.versionName
        ? t("taskCenter.closeHintNamed", { name: progress.versionName })
        : t("taskCenter.closeHint")),
    reason.unsaved && t("versions.notSavedHint"),
  ].filter((text): text is string => Boolean(text));

  return (
    <Confirmation
      title={t(COPY[main].title)}
      reversible={main === "install" || main === "unsaved" ? false : undefined}
      content={losses.map((text, index) => ({
        text,
        ...(index === 0 ? { color: "warning" as const } : {}),
      }))}
      onClose={() => setReason(null)}
      buttons={[
        {
          text: t("versions.willReturn"),
          color: "secondary",
          onClick: () => setReason(null),
        },
        {
          color: "danger",
          text: t(COPY[main].confirm),
          onClick: async () => {
            if (reason.install) await cancelActiveInstall();
            if (reason.servers) await api.server.stopAll();
            setReason(null);
            await api.other.confirmClose();
          },
        },
      ]}
    />
  );
}
