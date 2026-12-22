import { useTranslation } from "react-i18next";
import { Loader2, ServerCog } from "@/components/icons";
import { Button } from "@/components/ui/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@/components/ui/empty";
import { GrubieMedia } from "@renderer/features/grubie/GrubieMedia";

export function ServerCreateEmpty({
  blockedReason,
  isInstalling,
  onCreate,
}: {
  blockedReason?: string;
  isInstalling: boolean;
  onCreate: () => void;
}) {
  const { t } = useTranslation();

  return (
    <Empty className="h-full rounded-xl bg-surface-2">
      <EmptyHeader>
        <GrubieMedia icon={ServerCog} mood="build" />
        <EmptyTitle>{t("versions.serverEmpty.title")}</EmptyTitle>
        <EmptyDescription className="max-w-md">
          {t("versions.serverEmpty.hint")}
        </EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        <Button
          variant="outline"
          disabled={!!blockedReason || isInstalling}
          onClick={onCreate}
        >
          {isInstalling ? <Loader2 className="animate-spin" /> : <ServerCog />}
          {t("versions.serverInstall")}
        </Button>
        {blockedReason && (
          <p className="text-xs text-faint">{blockedReason}</p>
        )}
      </EmptyContent>
    </Empty>
  );
}
