import { getDefaultStore } from "jotai";
import { useTranslation } from "react-i18next";
import { isOverridden, setOverride } from "@/shared/instanceSettings";
import { Confirmation } from "@renderer/components/Modals/Confirmation";
import { formatGigabytes } from "@renderer/features/settings/memory";
import { versionsAtom } from "@renderer/stores/atoms";
import { showFailureToast } from "@renderer/utilities/failures";
import { uiJournal } from "@renderer/utilities/journal";
import { patchSettings } from "@renderer/utilities/persistSettings";
import type { LaunchMemoryShortfall } from "./launchMemory";
import { runGame } from "./runGame";
import type { RunGameParams } from "./types";

async function saveLaunchMemory(
  params: RunGameParams,
  mb: number,
): Promise<void> {
  const version = params.version;
  if (!version || !isOverridden(version.version.overrides, "xmx")) {
    await patchSettings({ xmx: mb });
    return;
  }

  const previous = version.version.overrides;
  version.version.overrides = setOverride(previous, "xmx", mb);
  if (!(await version.save())) {
    version.version.overrides = previous;
    throw new Error("The instance file was not written");
  }
  const store = getDefaultStore();
  store.set(versionsAtom, [...store.get(versionsAtom)]);
}

export function LaunchMemoryDialog({
  params,
  shortfall,
  onClose,
}: {
  params: RunGameParams;
  shortfall: LaunchMemoryShortfall;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const free = formatGigabytes(shortfall.availableMb);
  const fitMb = shortfall.fitMb;
  const limit = fitMb === null ? "" : formatGigabytes(fitMb);

  const launch = async () => {
    onClose();
    await runGame({ ...params, skipMemoryCheck: true });
  };

  const launchWithLimit = async (mb: number) => {
    try {
      await saveLaunchMemory(params, mb);
    } catch (error) {
      showFailureToast(t("settings.saveFailed"), error, {
        channels: ["fs:writeJSON", "version:save"],
      });
      return;
    }
    uiJournal.info("launch", "memory lowered to fit this computer", {
      from: shortfall.allocatedMb,
      to: mb,
      totalMb: shortfall.totalMb,
    });
    await launch();
  };

  return (
    <Confirmation
      onClose={onClose}
      title={t("launchMemory.title")}
      content={[
        {
          color: "warning",
          text: shortfall.lowFree
            ? t("launchMemory.lowFree", { free })
            : t("launchMemory.text", {
                free,
                allocated: formatGigabytes(shortfall.allocatedMb),
              }),
        },
        ...(fitMb !== null
          ? [
              {
                text: t("launchMemory.overLimit", {
                  total: formatGigabytes(shortfall.totalMb),
                  limit,
                }),
              },
            ]
          : []),
        ...(!shortfall.lowFree && fitMb === null
          ? [{ text: t("launchMemory.hint") }]
          : []),
      ]}
      buttons={[
        { text: t("common.cancel"), onClick: onClose },
        fitMb !== null
          ? {
              text: t("launchMemory.playWithLimit", { limit }),
              color: "primary",
              onClick: () => launchWithLimit(fitMb),
            }
          : {
              text: t("launchMemory.playAnyway"),
              color: "primary",
              onClick: launch,
            },
      ]}
    />
  );
}
