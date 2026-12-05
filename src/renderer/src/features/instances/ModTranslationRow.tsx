import { useAtomValue } from "jotai";
import { useTranslation } from "react-i18next";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { settingsAtom } from "@renderer/stores/atoms";
import { Hint } from "@renderer/components/Hint";
import { SettingRow } from "@renderer/features/settings/SettingsPrimitives";
import {
  modTranslationLocale,
  supportsModTranslation,
} from "@/types/ModTranslations";
import {
  describeTranslation,
  useModTranslationStatus,
} from "./useModTranslationStatus";

export function canTranslateMods(
  launcherLang: string | undefined,
  mcVersion: string,
  loader: string,
): boolean {
  return (
    !!modTranslationLocale(launcherLang) &&
    supportsModTranslation(mcVersion) &&
    loader !== "vanilla"
  );
}

export function ModTranslationRow({
  versionPath,
  mcVersion,
  loader,
  disabled,
  onOpen,
}: {
  versionPath: string;
  mcVersion: string;
  loader: string;
  disabled?: boolean;
  onOpen: () => void;
}) {
  const { t } = useTranslation();
  const settings = useAtomValue(settingsAtom);
  const visible = canTranslateMods(settings.lang, mcVersion, loader);
  const { status, switching, toggle } = useModTranslationStatus(
    versionPath,
    visible,
  );

  if (!visible) return null;

  const enabled = status?.enabled ?? false;
  const line = describeTranslation(status, t);

  return (
    <SettingRow
      title={t("modTranslations.title")}
      hint={enabled ? undefined : line.text}
      control={
        <span className="flex items-center gap-2">
          <Button
            type="button"
            size="sm"
            variant="ghost"
            className="text-muted-foreground"
            onClick={onOpen}
          >
            {t("modTranslations.panel.open")}
          </Button>
          <Switch
            aria-label={t("modTranslations.title")}
            disabled={disabled || switching || !status}
            checked={enabled}
            onCheckedChange={toggle}
          />
        </span>
      }
    >
      {enabled && (
        <Hint variant="text" truncatedOnly content={line.text}>
          <p
            className={cn(
              "truncate text-xs",
              line.tone === "warning" ? "text-warning" : "text-faint",
            )}
          >
            {line.text}
          </p>
        </Hint>
      )}
    </SettingRow>
  );
}
