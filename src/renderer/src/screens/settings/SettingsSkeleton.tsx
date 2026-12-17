import { useTranslation } from "react-i18next";
import { cn } from "@/lib/utils";
import { Skeleton } from "@/components/ui/skeleton";
import { PageHeader } from "@renderer/components/layout/PageHeader";
import {
  SETTINGS_SECTIONS,
  resolveSettingsSection,
} from "@renderer/features/settings/catalog";
import { SETTINGS_SECTION_ICON } from "./sectionIcons";

const GROUPS = [
  { title: "w-24", rows: ["w-40", "w-32", "w-44"] },
  { title: "w-32", rows: ["w-36", "w-28"] },
  { title: "w-20", rows: ["w-32", "w-40", "w-24"] },
];

export function SettingsSkeleton({ section }: { section?: string }) {
  const { t } = useTranslation();
  const active = resolveSettingsSection(section) ?? "game";

  return (
    <div className="flex h-full min-h-0 flex-col gap-4">
      <PageHeader
        title={t("settings.title")}
        actions={
          <>
            <Skeleton className="h-8 w-40 rounded-lg" />
            <Skeleton className="size-8 rounded-lg" />
            <Skeleton className="h-8 w-64 rounded-lg" />
          </>
        }
      />

      <div className="flex min-h-0 flex-1 gap-6">
        <nav
          aria-label={t("settings.title")}
          className="surface-lit flex w-48 shrink-0 flex-col gap-0.5 overflow-hidden rounded-xl bg-surface-2 p-1.5"
        >
          {SETTINGS_SECTIONS.map((id) => {
            const Icon = SETTINGS_SECTION_ICON[id];
            return (
              <span
                key={id}
                className={cn(
                  "flex h-9 shrink-0 items-center gap-2 rounded-lg px-3 text-sm font-medium",
                  active === id
                    ? "bg-row-selected text-foreground"
                    : "text-muted-foreground",
                )}
              >
                <Icon className="size-4 shrink-0 text-faint" />
                <span className="min-w-0 flex-1 truncate">
                  {t(`settings.sections.${id}`)}
                </span>
              </span>
            );
          })}
        </nav>

        <div
          aria-busy
          className="flex min-h-0 min-w-0 flex-1 flex-col gap-4 overflow-hidden pr-1 pb-1"
        >
          {GROUPS.map((group, groupIndex) => (
            <section
              key={groupIndex}
              className="surface-lit flex shrink-0 flex-col overflow-hidden rounded-xl bg-surface-2"
            >
              <header className="flex h-10 shrink-0 items-center gap-2 px-4">
                <Skeleton className="size-4 shrink-0 rounded" />
                <Skeleton className={cn("h-3 rounded", group.title)} />
              </header>
              <div className="divide-y divide-border">
                {group.rows.map((width, rowIndex) => (
                  <div key={rowIndex} className="px-4 py-2.5">
                    <div className="flex min-h-8 items-center justify-between gap-4">
                      <div className="flex min-w-0 flex-col gap-1.5">
                        <Skeleton className={cn("h-3 rounded", width)} />
                        <Skeleton className="h-2.5 w-56 rounded" />
                      </div>
                      <Skeleton className="h-5 w-9 shrink-0 rounded-full" />
                    </div>
                  </div>
                ))}
              </div>
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}
