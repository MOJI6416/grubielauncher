import { useTranslation } from "react-i18next";
import { CloudDownload, TriangleAlert } from "@/components/icons";
import { cn } from "@/lib/utils";
import { Hint } from "@renderer/components/Hint";
import { InstanceStatusKind } from "./instanceStatus";

const TONE: Record<InstanceStatusKind, string> = {
  running: "bg-success/12 text-success",
  broken: "bg-destructive/12 text-destructive",
  update: "bg-warning/12 text-warning",
};

export function InstanceStatusChip({
  kind,
  detail,
  className,
}: {
  kind: InstanceStatusKind;
  detail?: string;
  className?: string;
}) {
  const { t } = useTranslation();

  const label =
    kind === "running"
      ? t("versions.running")
      : kind === "broken"
        ? t("versions.state.notInstalled")
        : t("versions.state.needsUpdate");

  const chip = (
    <span
      className={cn(
        "flex h-5 shrink-0 items-center gap-1.5 rounded-md px-1.5 text-xs font-medium whitespace-nowrap",
        TONE[kind],
        className,
      )}
    >
      {kind === "running" && (
        <span className="size-1.5 shrink-0 animate-pulse rounded-full bg-success" />
      )}
      {kind === "update" && <CloudDownload className="size-3 shrink-0" />}
      {kind === "broken" && <TriangleAlert className="size-3 shrink-0" />}
      <span className="truncate">{label}</span>
      {detail && (
        <span className="tabular-nums opacity-80">{detail}</span>
      )}
    </span>
  );

  return (
    <Hint variant="text" truncatedOnly content={label}>
      {chip}
    </Hint>
  );
}
