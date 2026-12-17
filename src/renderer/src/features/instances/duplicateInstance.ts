import { getDefaultStore } from "jotai";
import i18n from "@renderer/i18n";
import { toast } from "@renderer/utilities/toast";
import { Version } from "@renderer/classes/Version";
import { accountAtom, versionsAtom } from "@renderer/stores/atoms";
import { claimUnownedInstances } from "@renderer/utilities/version";
import { navigate } from "@renderer/navigation/navigate";
import {
  reportIpcFailure,
  showFailureToast,
} from "@renderer/utilities/failures";
import { suggestInstanceName } from "@renderer/features/newInstance/nameValidation";
import { instanceKey } from "./selectors";
import { countFeature } from "@renderer/features/usage/usage";

const api = window.api;

let isDuplicating = false;

export function buildDuplicateName(
  sourceName: string,
  takenNames: string[],
): string {
  return suggestInstanceName(
    i18n.t("versions.copyName", { name: sourceName }),
    takenNames,
  );
}

export async function duplicateInstance(source: Version): Promise<void> {
  if (isDuplicating) return;

  const store = getDefaultStore();
  const t = i18n.t.bind(i18n);
  const sourceName = source.version.name;
  const targetName = buildDuplicateName(
    sourceName,
    store.get(versionsAtom).map((instance) => instance.version.name),
  );

  if (!targetName) {
    showFailureToast(t("versions.duplicateError"), null, {
      subject: sourceName,
      fallbackDescription: t("versions.duplicateErrorHint"),
    });
    return;
  }

  isDuplicating = true;
  const toastId = toast.progress(t("versions.duplicating"), {
    subject: sourceName,
  });

  try {
    const conf = await api.version.duplicate(sourceName, targetName);

    if (!conf) {
      if (
        !reportIpcFailure(t("versions.duplicateError"), ["version:duplicate"], {
          toastId,
        })
      ) {
        showFailureToast(t("versions.duplicateError"), null, {
          toastId,
          subject: sourceName,
          fallbackDescription: t("versions.duplicateErrorHint"),
        });
      }
      return;
    }

    const instance = new Version(conf);
    await instance.init();
    await claimUnownedInstances([instance], store.get(accountAtom) ?? null);

    store.set(versionsAtom, [...store.get(versionsAtom), instance]);

    countFeature("manage.duplicate");
    toast.success(t("versions.duplicated"), {
      id: toastId,
      subject: conf.name,
      details: t("versions.duplicatedHint"),
    });

    navigate({ name: "instance", id: instanceKey(instance) });
  } catch (error) {
    showFailureToast(t("versions.duplicateError"), error, {
      toastId,
      subject: sourceName,
    });
  } finally {
    isDuplicating = false;
  }
}
