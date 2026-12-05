import { useTranslation } from "react-i18next";
import { HardDrive, Loader2 } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { LocalDrive } from "@/types/DataLocation";
import { Hint } from "@renderer/components/Hint";
import { otherDrives, suggestedDrive } from "./drives";

export function DriveChoices({
  drives,
  root,
  freeBytes,
  checking,
  disabled,
  bytes,
  onChoose,
  className,
}: {
  drives: LocalDrive[];
  root: string;
  freeBytes: number | null;
  checking: string | null;
  disabled?: boolean;
  bytes: (value: number) => string;
  onChoose: (drive: string) => void;
  className?: string;
}) {
  const { t } = useTranslation();
  const choices = otherDrives(drives, root);
  if (choices.length === 0) return null;

  const suggested = suggestedDrive(drives, root, freeBytes);

  return (
    <span
      className={cn("flex min-w-0 flex-wrap items-center gap-1", className)}
    >
      <span className="text-2xs text-faint">
        {t("dataLocation.otherDrives")}
      </span>
      <span className="flex flex-wrap items-center gap-1">
        {choices.map((drive) => {
          const letter = drive.root.slice(0, 2);
          const free = bytes(drive.freeBytes);
          const label = t("dataLocation.driveHint", { drive: letter, free });
          const isSuggested = suggested?.root === drive.root;

          return (
            <Hint key={drive.root} content={label}>
              <Button
                type="button"
                size="xs"
                variant={isSuggested ? "outline" : "secondary"}
                disabled={disabled || checking !== null}
                aria-label={label}
                onClick={() => onChoose(drive.root)}
              >
                {checking === drive.root ? (
                  <Loader2 className="animate-spin" />
                ) : (
                  <HardDrive />
                )}
                {letter}
                <span className="text-muted-foreground tabular-nums">
                  {free}
                </span>
              </Button>
            </Hint>
          );
        })}
      </span>
    </span>
  );
}
