import { ReactNode, useState } from "react";
import { useAtomValue } from "jotai";
import { useTranslation } from "react-i18next";
import { CircleCheck, HelpCircle, TriangleAlert } from "@/components/icons";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Hint } from "@renderer/components/Hint";
import { Grubie } from "@renderer/features/grubie/Grubie";
import { mascotEnabledAtom } from "@renderer/features/grubie/look";
import { CrashFixes } from "./CrashFixes";
import { ExitCodeInfo } from "./runs";
import { useRedact } from "@renderer/features/streamer/streamerMode";

export type CrashTone = "crash" | "unknown" | "clean";

export function CrashCard({
  tone,
  title,
  hint,
  exit,
  culprits,
  actions,
  versionName,
  ruleId = null,
}: {
  tone: CrashTone;
  title: string;
  hint?: string;
  exit: { code: number | null; info: ExitCodeInfo } | null;
  culprits: string[];
  actions: ReactNode;
  versionName: string | null | undefined;
  ruleId?: string | null;
}) {
  const { t } = useTranslation();
  const redact = useRedact();
  const withGrubie = useAtomValue(mascotEnabledAtom) && tone !== "clean";
  const [fixed, setFixed] = useState(false);

  const Icon =
    tone === "crash"
      ? TriangleAlert
      : tone === "unknown"
        ? HelpCircle
        : CircleCheck;

  return (
    <div className="surface-lit flex shrink-0 flex-col gap-3 rounded-xl bg-surface-2 p-4">
      <div
        className={cn(
          "flex min-w-0",
          withGrubie ? "items-center gap-4" : "items-start gap-2.5",
        )}
      >
        {withGrubie ? (
          <Grubie
            size={1}
            mood={fixed ? "idle" : tone === "crash" ? "broken" : "think"}
            greeting={tone === "crash" ? "crash" : undefined}
            className="ml-1"
          />
        ) : (
          <Icon
            className={cn(
              "mt-0.5 size-4 shrink-0",
              tone === "crash" && "text-destructive",
              tone === "unknown" && "text-warning",
              tone === "clean" && "text-success",
            )}
          />
        )}

        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <p className="text-sm leading-snug font-medium text-foreground">
            {redact.text(title)}
          </p>

          {hint && (
            <Hint
              content={redact.text(hint)}
              variant="text"
              truncatedOnly
              className="max-w-96 [overflow-wrap:anywhere]"
            >
              <p className="line-clamp-2 text-xs leading-snug text-muted-foreground [overflow-wrap:anywhere]">
                {redact.text(hint)}
              </p>
            </Hint>
          )}
        </div>
      </div>

      <div className="flex min-w-0 flex-wrap items-center gap-1.5">
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
          {exit && exit.code !== null && (
            <Hint content={`${t("logs.exitCode")} ${exit.code}`}>
              <Badge
                variant="outline"
                className="shrink-0 gap-1 whitespace-nowrap text-xs font-normal text-muted-foreground"
              >
                {t(`logs.exit.${exit.info.verdict}`)}
                <span className="text-faint tabular-nums">
                  {exit.info.hex ?? exit.code}
                </span>
              </Badge>
            </Hint>
          )}

          {culprits.length > 0 && (
            <>
              <span className="text-xs text-muted-foreground">
                {t("crash.culprits")}:
              </span>
              {culprits.map((culprit) => (
                <Badge
                  key={culprit}
                  variant="outline"
                  className="max-w-full min-w-0 border-destructive/40 font-mono text-xs font-normal"
                >
                  <Hint content={culprit} variant="text" truncatedOnly>
                    <span className="min-w-0 truncate">{culprit}</span>
                  </Hint>
                </Badge>
              ))}
            </>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-1.5">{actions}</div>
      </div>

      <CrashFixes
        versionName={versionName}
        ruleId={ruleId}
        culprits={culprits}
        onFixed={setFixed}
      />
    </div>
  );
}
