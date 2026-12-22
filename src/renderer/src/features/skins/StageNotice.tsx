import { useTranslation } from "react-i18next";
import type { SkinCanvasUnavailable } from "./SkinCanvas";

export function StageNotice({ reason }: { reason: SkinCanvasUnavailable }) {
  const { t } = useTranslation();

  return (
    <div className="flex size-full items-center justify-center p-6">
      <p className="max-w-80 text-center text-sm text-muted-foreground">
        {t(`skinStage.unavailable.${reason}`)}
      </p>
    </div>
  );
}
