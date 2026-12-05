import { useTranslation } from "react-i18next";
import { Version } from "@renderer/classes/Version";
import { getLoaderInfo } from "@renderer/components/Loaders";
import type { KeyValueItem } from "@renderer/components/layout/KeyValue";
import { useRedact } from "@renderer/features/streamer/streamerMode";
import { javaLabel } from "@renderer/features/java/javaChoices";
import { copyWithFeedback } from "@renderer/utilities/copyFeedback";
import { formatBytes } from "@renderer/utilities/file";
import { buildPackShareUrl } from "@renderer/utilities/packShare";
import { usePackShortCode } from "@renderer/utilities/packShortCode";
import { shortenPath } from "./instanceOverview";
import { useInstanceDiskUsage } from "./useInstanceInsights";

export function useInstanceFacts({
  instance,
  isModded,
  loaderUpdate,
  onOpenLoader,
  onOpenModpack,
}: {
  instance: Version | undefined;
  isModded: boolean;
  loaderUpdate?: string;
  onOpenLoader: () => void;
  onOpenModpack: () => void;
}): KeyValueItem[] {
  const { t } = useTranslation();
  const redact = useRedact();
  const { size, isUnknown } = useInstanceDiskUsage(instance?.versionPath);
  const shortCode = usePackShortCode(
    instance?.version.shareCode || undefined,
    instance?.version.shortCode,
  );

  if (!instance) return [];

  const conf = instance.version;
  const shareCode = shortCode || conf.shareCode;
  const units = [0, 1, 2, 3, 4].map((index) => t(`sizes.${index}`));
  const java = instance.java
    ? `Java ${javaLabel(instance.java)}`
    : instance.javaMajorVersion
      ? `Java ${instance.javaMajorVersion}`
      : "—";
  const javaProblem = instance.java?.problem;
  const items: KeyValueItem[] = [];

  if (isModded) {
    items.push({
      id: "loader",
      label: t("versions.loader"),
      value: `${getLoaderInfo(conf.loader.name).name} ${conf.loader.version?.id ?? "—"}`,
      hint: loaderUpdate
        ? t("versions.facts.loaderUpdate", { version: loaderUpdate })
        : undefined,
      onSelect: onOpenLoader,
    });
  }

  if (conf.modpack) {
    items.push({
      id: "modpack",
      label: t("versions.facts.modpack"),
      value: [conf.modpack.title, conf.modpack.versionNumber]
        .filter(Boolean)
        .join(" "),
      onSelect: onOpenModpack,
    });
  }

  items.push(
    {
      id: "java",
      label: t("versions.facts.java"),
      value: javaProblem
        ? `${java} · ${t(`versions.facts.javaProblem.${javaProblem}`)}`
        : java,
      hint:
        javaProblem === "not_installed"
          ? t("versions.facts.javaNotInstalled", {
              major: instance.java?.major ?? instance.javaMajorVersion,
            })
          : javaProblem
            ? t(`java.launch.${javaProblem}`)
            : undefined,
    },
    {
      id: "disk",
      label: t("versions.facts.diskUsage"),
      value: isUnknown ? "?" : size === null ? "…" : formatBytes(size, units, 1),
    },
    {
      id: "folder",
      label: t("versions.facts.folder"),
      value: shortenPath(redact.path(instance.versionPath)),
      hint: redact.path(instance.versionPath),
      onSelect: () => void copyWithFeedback(instance.versionPath),
    },
  );

  if (shareCode) {
    items.push({
      id: "link",
      label: t("versions.facts.link"),
      value: `/${redact.value(shareCode)}`,
      hint: t("versions.copyShareLink"),
      onSelect: () => void copyWithFeedback(buildPackShareUrl(shareCode)),
    });
  }

  return items;
}
