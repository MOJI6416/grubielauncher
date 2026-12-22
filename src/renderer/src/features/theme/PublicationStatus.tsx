import { useTranslation } from "react-i18next";
import { cn } from "@/lib/utils";
import type { PublishedStatus } from "@/shared/themeGallery";

const STATUS_TONE: Record<PublishedStatus, string> = {
  approved: "bg-success",
  pending: "bg-warning",
  rejected: "bg-destructive",
};

export function PublicationStatus({
  status,
  className,
}: {
  status: PublishedStatus;
  className?: string;
}) {
  const { t } = useTranslation();

  return (
    <span
      className={cn(
        "flex shrink-0 items-center gap-1.5 text-xs text-muted-foreground",
        className,
      )}
    >
      <span
        aria-hidden
        className={cn("size-1.5 rounded-full", STATUS_TONE[status])}
      />
      {t(`theme.gallery.status.${status}`)}
    </span>
  );
}
