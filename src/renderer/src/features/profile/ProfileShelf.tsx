import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { useAtomValue } from "jotai";
import { AlertTriangle, EyeOff, type IconComponent } from "@/components/icons";
import { Button } from "@/components/ui/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
} from "@/components/ui/empty";
import { Panel } from "@renderer/components/layout/Panel";
import type { GrubieProps } from "@renderer/features/grubie/GrubieCanvas";
import { GrubieMedia } from "@renderer/features/grubie/GrubieMedia";
import { networkAtom } from "@renderer/stores/atoms";
import { formatNumber } from "@renderer/utilities/numbers";

export interface ShelfSource {
  isLoading: boolean;
  isError: boolean;
  isHidden?: boolean;
  onRetry?: () => void;
}

export interface ShelfTexts {
  title: string;
  errorText: string;
  emptyText: string;
  emptyAction?: ReactNode;
}

export function ProfileShelf({
  icon,
  title,
  downloads,
  source: { isLoading, isError, isHidden = false, onRetry },
  skeleton,
  errorText,
  isEmpty,
  emptyText,
  emptyAction,
  children,
}: ShelfTexts & {
  icon: IconComponent;
  downloads: number;
  source: ShelfSource;
  skeleton: ReactNode;
  isEmpty: boolean;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  const isBackendOnline = useAtomValue(networkAtom);
  const isKnown = !isLoading && !isError && !isHidden;

  return (
    <Panel
      icon={icon}
      title={title}
      className="h-full flex-1"
      bodyClassName="flex min-h-0 flex-col px-4 pb-4"
      action={
        <span className="text-xs whitespace-nowrap text-muted-foreground tabular-nums">
          {t("ownModpacks.totalDownloads", {
            value: isKnown ? formatNumber(downloads) : "—",
          })}
        </span>
      }
    >
      <div className="-mr-1 min-h-0 flex-1 overflow-y-auto pr-1">
        {isLoading ? (
          skeleton
        ) : isHidden ? (
          <ShelfNote
            icon={EyeOff}
            mood="refuse"
            text={t("profile.publicProfileHidden")}
          />
        ) : !isBackendOnline || isError ? (
          <ShelfNote
            icon={AlertTriangle}
            mood={isBackendOnline ? "broken" : "offline"}
            text={isBackendOnline ? errorText : t("app.backendUnavailable")}
            action={
              isBackendOnline && onRetry ? (
                <Button variant="outline" size="sm" onClick={onRetry}>
                  {t("common.retry")}
                </Button>
              ) : undefined
            }
          />
        ) : isEmpty ? (
          <ShelfNote
            icon={icon}
            mood="sit"
            text={emptyText}
            action={emptyAction}
          />
        ) : (
          children
        )}
      </div>
    </Panel>
  );
}

function ShelfNote({
  icon,
  mood,
  text,
  action,
}: {
  icon: IconComponent;
  mood: GrubieProps["mood"];
  text: string;
  action?: ReactNode;
}) {
  return (
    <Empty className="h-44 flex-none px-8">
      <EmptyHeader>
        <GrubieMedia icon={icon} mood={mood} size={1} />
        <EmptyDescription>{text}</EmptyDescription>
      </EmptyHeader>
      {action && <EmptyContent>{action}</EmptyContent>}
    </Empty>
  );
}
