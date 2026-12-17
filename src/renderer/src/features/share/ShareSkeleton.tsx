import { useTranslation } from "react-i18next";
import {
  ChevronLeft,
  ChevronRight,
  CircleHelp,
  ListChecks,
  PenLine,
} from "@/components/icons";
import { Skeleton } from "@/components/ui/skeleton";
import { Panel } from "@renderer/components/layout/Panel";
import { PUBLISH_FIELD_LABEL_KEYS, publishFieldIds } from "./publishFields";

export function ShareSkeleton({
  shareType = "new",
  parent,
}: {
  shareType?: "new" | "update";
  parent?: string;
}) {
  const { t } = useTranslation();
  const title =
    shareType === "new" ? t("versions.share") : t("versions.publish");

  return (
    <div aria-busy className="flex h-full min-h-0 flex-col">
      <div className="mb-2 flex h-7 min-w-0 items-center gap-1 px-0.5">
        <span className="-ml-1 flex h-7 shrink-0 items-center gap-1 rounded-md pr-1.5 pl-1 text-sm text-muted-foreground">
          <ChevronLeft className="size-3.5" />
          {parent ?? t("versions.shareOptions")}
        </span>
        <ChevronRight aria-hidden className="size-3.5 shrink-0 text-faint" />
        <h3 className="min-w-0 truncate text-sm font-medium text-foreground">
          {title}
        </h3>
      </div>

      <div className="flex min-h-0 flex-1 gap-4">
        <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-4">
          <Panel
            icon={ListChecks}
            title={
              shareType === "update"
                ? t("share.publish.whatUpdateTitle")
                : t("share.publish.whatTitle")
            }
            className="min-h-0 shrink"
            bodyClassName="flex flex-col gap-2 overflow-hidden px-2 pb-3"
          >
            <div className="grid gap-px">
              {publishFieldIds(shareType).map((id) => (
                <div
                  key={id}
                  className="flex h-10 items-center gap-3 rounded-lg px-3 text-sm"
                >
                  <Skeleton className="size-4 shrink-0 rounded-[4px]" />
                  <span className="min-w-0 flex-1 truncate">
                    {t(PUBLISH_FIELD_LABEL_KEYS[id])}
                  </span>
                  {id === "other" ? (
                    <span className="flex size-8 shrink-0 items-center justify-center">
                      <Skeleton className="size-4 rounded" />
                    </span>
                  ) : (
                    <Skeleton className="h-2.5 w-10 shrink-0 rounded" />
                  )}
                </div>
              ))}
            </div>
          </Panel>
        </div>

        <div className="flex min-h-0 w-[320px] shrink-0 flex-col gap-4">
          <Panel
            icon={PenLine}
            title={t("share.description.label")}
            action={<Skeleton className="h-2.5 w-12 rounded" />}
            className="shrink-0"
            bodyClassName="flex flex-col gap-3 px-4 pb-4"
          >
            <Skeleton className="h-16 w-full rounded-lg" />

            <div className="flex items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-1.5">
                <p className="text-sm">{t("share.catalogPublic")}</p>
                <span className="inline-flex size-4 shrink-0 items-center justify-center text-faint">
                  <CircleHelp className="size-3.5" />
                </span>
              </div>
              <Skeleton className="h-[1.15rem] w-8 shrink-0 rounded-full" />
            </div>
          </Panel>

          <Panel className="shrink-0" bodyClassName="flex flex-col gap-3 p-4">
            <div className="flex h-5 items-center">
              <Skeleton className="h-3 w-4/5 rounded" />
            </div>
            <Skeleton className="h-9 w-full rounded-lg" />
            {shareType === "update" && (
              <Skeleton className="h-9 w-full rounded-lg" />
            )}
          </Panel>
        </div>
      </div>
    </div>
  );
}
