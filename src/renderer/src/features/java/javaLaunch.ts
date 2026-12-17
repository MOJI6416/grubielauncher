import { toast } from "@renderer/utilities/toast";
import i18n from "@renderer/i18n";
import type { Version } from "@renderer/classes/Version";
import { navigate } from "@renderer/navigation/navigate";
import { instanceKey } from "@renderer/features/instances/selectors";
import { showErrorToast } from "@renderer/utilities/errorToast";
import { uiJournal } from "@renderer/utilities/journal";
import { ignoreFailure } from "@renderer/utilities/ignoreFailure";
import { showFailureToast } from "@renderer/utilities/failures";

const api = window.api;

async function installRosettaFromToast(): Promise<void> {
  const t = i18n.t.bind(i18n);
  const toastId = toast.progress(t("java.launch.rosettaInstalling"));
  const installed = await api.java
    .installRosetta(t("java.launch.rosettaPrompt"))
    .catch(ignoreFailure);
  toast.dismiss(toastId);

  uiJournal.info("launch", "rosetta install finished", { installed });
  if (installed)
    toast.success(t("java.launch.rosettaInstalled"), {
      description: t("java.launch.rosettaInstalledHint"),
    });
  else
    showFailureToast(t("java.launch.rosettaFailed"), undefined, {
      channels: ["java:installRosetta"],
      description: t("java.launch.rosettaFailedHint"),
      details: t("java.launch.rosettaFailedDetails"),
    });
}

export async function prepareJavaForLaunch(version: Version): Promise<boolean> {
  const t = i18n.t.bind(i18n);
  const downloading = version.java?.problem === "not_installed";
  const toastId = downloading
    ? toast.progress(
        t("java.launch.downloading", { major: version.java?.major }),
      )
    : undefined;

  const result = await api.java.prepare(version.version).finally(() => {
    if (toastId !== undefined) toast.dismiss(toastId);
  });

  uiJournal.info("launch", "java prepared", {
    ok: result.ok,
    problem: result.ok ? undefined : result.problem,
    major: result.java?.major,
    required: result.java?.requiredMajor,
    via: result.java?.via,
    source: result.java?.source,
    vendor: result.java?.vendor,
  });

  if (result.ok) {
    version.java = result.java;
    version.javaPath = result.java.client;
    return true;
  }

  const major = result.java?.major;
  const openSettings = {
    label: t("java.launch.openSettings"),
    onClick: () =>
      navigate({ name: "instance", id: instanceKey(version), tab: "settings" }),
  };

  switch (result.problem) {
    case "busy":
      toast.error(t("java.launch.busy"), {
        description: t("java.launch.busyHint"),
      });
      break;
    case "download_failed":
      showErrorToast(t("java.launch.downloadFailed", { major }), {
        description: t("java.launch.downloadFailedHint"),
      });
      break;
    case "rosetta_missing":
      toast.error(t("java.launch.rosettaMissing"), {
        description: t("java.launch.rosettaHint"),
        duration: 30000,
        action: {
          label: t("java.launch.installRosetta"),
          onClick: () => void installRosettaFromToast(),
        },
      });
      break;
    case "missing":
    case "untrusted":
      toast.error(
        result.problem === "missing"
          ? t("java.launch.missingToast")
          : t("java.launch.untrustedToast"),
        {
          description: t("java.launch.chosenHint"),
          action: openSettings,
        },
      );
      break;
    default:
      toast.error(t("java.launch.notInstalled", { major }), {
        description: t("java.launch.notInstalledHint"),
      });
  }

  return false;
}
