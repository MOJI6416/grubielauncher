import { useTranslation } from "react-i18next";
import {
  CalendarClock,
  Info,
  Link2,
  ListChecks,
  PackageCheck,
  RefreshCw,
  Share2,
  type IconComponent,
} from "@/components/icons";
import { Panel } from "@renderer/components/layout/Panel";

function HintSteps({
  steps,
}: {
  steps: { icon: IconComponent; text: string }[];
}) {
  return steps.map((step) => (
    <div
      key={step.text}
      className="flex min-w-0 items-start gap-2 rounded-lg bg-surface-1 p-2"
    >
      <step.icon className="mt-0.5 size-3.5 shrink-0 text-faint" />
      <p className="min-w-0 text-xs leading-snug text-muted-foreground">
        {step.text}
      </p>
    </div>
  ));
}

export function PublishingHints() {
  const { t } = useTranslation();

  return (
    <Panel
      icon={Info}
      title={t("ownModpacks.helpTitle")}
      className="shrink-0"
      bodyClassName="grid grid-cols-3 gap-2 px-4 pb-4"
    >
      <HintSteps
        steps={[
          { icon: Share2, text: t("ownModpacks.helpStep1") },
          { icon: Link2, text: t("ownModpacks.helpStep2") },
          { icon: CalendarClock, text: t("ownModpacks.helpStep3") },
        ]}
      />
    </Panel>
  );
}

export function InstallHints() {
  const { t } = useTranslation();

  return (
    <Panel className="shrink-0" bodyClassName="grid grid-cols-3 gap-2 p-4">
      <HintSteps
        steps={[
          { icon: PackageCheck, text: t("profile.publicModpacksHint1") },
          { icon: RefreshCw, text: t("profile.publicModpacksHint2") },
          { icon: ListChecks, text: t("profile.publicModpacksHint3") },
        ]}
      />
    </Panel>
  );
}
