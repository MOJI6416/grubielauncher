import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "@renderer/utilities/toast";
import type {
  DataLocationInfo,
  DataLocationPlan,
  LocalDrive,
} from "@/types/DataLocation";
import { showFailureToast } from "@renderer/utilities/failures";
import { ignoreFailure } from "@renderer/utilities/ignoreFailure";
import { formatBytes } from "@renderer/utilities/file";
import { countFeature } from "@renderer/features/usage/usage";

const api = window.api;

export type ReadyDataPlan = Exclude<DataLocationPlan, { kind: "error" }>;

export function useBytesFormatter(): (value: number) => string {
  const { t } = useTranslation();
  const sizes = [
    t("sizes.0"),
    t("sizes.1"),
    t("sizes.2"),
    t("sizes.3"),
    t("sizes.4"),
  ];
  return (value: number) => formatBytes(value, sizes, 1);
}

export function useDataLocationChooser() {
  const { t } = useTranslation();
  const bytes = useBytesFormatter();
  const [info, setInfo] = useState<DataLocationInfo | null>(null);
  const [drives, setDrives] = useState<LocalDrive[]>([]);
  const [checking, setChecking] = useState<string | null>(null);
  const [plan, setPlan] = useState<ReadyDataPlan | null>(null);
  const [applying, setApplying] = useState(false);

  const sizes = (target: { bytes?: number; freeBytes?: number | null }) => ({
    size: bytes(target.bytes ?? 0),
    free: bytes(target.freeBytes ?? 0),
  });

  useEffect(() => {
    void api.dataLocation.get().then(setInfo).catch(ignoreFailure);
    void api.dataLocation.drives().then(setDrives).catch(ignoreFailure);
  }, []);

  const choose = async (source: "pick" | "default" | { drive: string }) => {
    setChecking(typeof source === "string" ? source : source.drive);
    if (typeof source !== "string") countFeature("dataLocation.drive");
    try {
      const next =
        source === "pick"
          ? await api.dataLocation.pick()
          : source === "default"
            ? await api.dataLocation.planDefault()
            : await api.dataLocation.planDrive(source.drive);
      if (!next) return;

      if (next.kind === "error") {
        toast.error(t("dataLocation.problems.failed"), {
          description: t(
            `dataLocation.problemHints.${next.problem}`,
            sizes(next),
          ),
          details: next.target,
        });
        return;
      }

      setPlan(next);
    } catch (error) {
      showFailureToast(t("dataLocation.problems.failed"), error, {
        channels: [
          "dataLocation:pick",
          "dataLocation:planDefault",
          "dataLocation:planDrive",
        ],
      });
    } finally {
      setChecking(null);
    }
  };

  const apply = async () => {
    if (!plan) return;
    countFeature("dataLocation.move");
    setApplying(true);

    try {
      const result = await api.dataLocation.apply(plan.kind);
      if (result.ok) return;
      toast.error(t("dataLocation.problems.failed"), {
        description:
          result.problem === "failed"
            ? undefined
            : t(
                `dataLocation.problemHints.${result.problem}`,
                sizes(plan.kind === "move" ? plan : {}),
              ),
      });
    } catch (error) {
      showFailureToast(t("dataLocation.problems.failed"), error, {
        channels: ["dataLocation:apply"],
      });
    }

    setApplying(false);
    setPlan(null);
  };

  const cancel = useCallback(() => setPlan(null), []);

  return {
    info,
    drives,
    checking,
    plan,
    applying,
    choose,
    apply,
    cancel,
    bytes,
  };
}
