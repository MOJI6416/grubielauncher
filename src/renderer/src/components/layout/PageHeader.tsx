import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { ArrowLeft } from "@/components/icons";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Hint } from "@renderer/components/Hint";

export function PageHeader({
  title,
  meta,
  actions,
  onBack,
  className,
}: {
  title: ReactNode;
  meta?: ReactNode;
  actions?: ReactNode;
  onBack?: () => void;
  className?: string;
}) {
  const { t } = useTranslation();
  const text = typeof title === "string" ? title : undefined;

  return (
    <header
      className={cn("flex min-h-10 shrink-0 items-center gap-3", className)}
    >
      {onBack && (
        <Hint content={t("shell.back")}>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={t("shell.back")}
            onClick={onBack}
          >
            <ArrowLeft />
          </Button>
        </Hint>
      )}
      <div className="flex min-w-0 flex-1 items-baseline gap-3">
        <Hint content={text} variant="text" truncatedOnly>
          <h1 className="min-w-0 truncate text-xl font-semibold text-foreground">
            {title}
          </h1>
        </Hint>
        {meta && (
          <div className="flex min-w-0 shrink items-center gap-2 text-sm text-muted-foreground">
            {meta}
          </div>
        )}
      </div>
      {actions && (
        <div className="flex shrink-0 items-center gap-2">{actions}</div>
      )}
    </header>
  );
}
