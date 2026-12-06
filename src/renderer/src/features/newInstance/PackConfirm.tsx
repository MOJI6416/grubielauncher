import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import {
  Download,
  Repeat,
  RotateCw,
  TriangleAlert,
  PackagePlus,
  PackageOpen,
} from "@/components/icons";
import { Button } from "@/components/ui/button";
import { VirtualizedSelect } from "@/components/ui/virtualized-select";
import { Hint } from "@renderer/components/Hint";
import { KeyValue, type KeyValueItem } from "@renderer/components/layout/KeyValue";
import { Panel } from "@renderer/components/layout/Panel";
import { AuthorLink } from "@renderer/features/profile/AuthorLink";
import { formatBytes } from "@renderer/utilities/file";
import { shortenPath } from "@renderer/features/instances/instanceOverview";
import { getLoaderInfo } from "@renderer/components/Loaders";
import { summarizePackContent } from "./packSummary";
import type { NewInstanceState } from "./state";
import { useRedact } from "@renderer/features/streamer/streamerMode";
import { ContentProviderIcon } from "@renderer/components/ContentProviderIcon";
import { modpackProjectKey } from "@/shared/modpackMerge";
import { isProjectEnabled, optionalSummary } from "@/shared/modpackOptional";
import { PackContentList, type PackContentItem } from "./PackContentList";
import type { UnknownJar } from "./unknownJars";

export function PackConfirm({
  state,
  folderPath,
  warnings,
  isBusy,
  onRetryVersions,
  onChangePack,
  onSelectLoaderVersion,
  onToggleOptional,
  unknownJars = [],
  installUnknown,
  checkingJars = false,
  onToggleInstall,
}: {
  state: NewInstanceState;
  folderPath: string;
  warnings: string[];
  isBusy?: boolean;
  onRetryVersions?: () => void;
  onChangePack?: () => void;
  onSelectLoaderVersion: (id: string) => void;
  onToggleOptional?: (key: string, enabled: boolean) => void;
  unknownJars?: UnknownJar[];
  installUnknown?: ReadonlySet<string>;
  checkingJars?: boolean;
  onToggleInstall?: (key: string, install: boolean) => void;
}) {
  const { t } = useTranslation();
  const redact = useRedact();

  const summary = useMemo(() => summarizePackContent(state.mods), [state.mods]);
  const optionalKeys = state.pack?.importModpack?.optional;
  const optional = useMemo(
    () => optionalSummary(state.mods, optionalKeys),
    [optionalKeys, state.mods],
  );
  const contentItems = useMemo((): PackContentItem[] => {
    const keys = new Set(optionalKeys ?? []);
    const unknown = new Map(unknownJars.map((jar) => [jar.key, jar]));
    return state.mods.map((mod) => {
      const key = modpackProjectKey(mod);
      const jar = unknown.get(key);
      return {
        key,
        title: mod.title,
        iconUrl: mod.iconUrl,
        provider: mod.provider,
        projectType: mod.projectType,
        optional: keys.has(key),
        enabled: isProjectEnabled(mod),
        ...(jar
          ? {
              unknown: jar.checked ? ("unknown" as const) : ("unchecked" as const),
              install: installUnknown?.has(key) === true,
            }
          : {}),
      };
    });
  }, [installUnknown, optionalKeys, state.mods, unknownJars]);
  const footerText = checkingJars
    ? t("packContent.checkingJars")
    : unknownJars.length > 0
      ? t("packContent.unknownFooter")
      : optional.total > 0
        ? t("packContent.optionalFooter")
        : "";

  const sizes = [
    t("sizes.0"),
    t("sizes.1"),
    t("sizes.2"),
    t("sizes.3"),
    t("sizes.4"),
  ];

  const pack = state.pack;
  const loaderInfo = getLoaderInfo(state.loader);
  const hasArguments =
    state.runArguments.game !== "" || state.runArguments.jvm !== "";
  const extraFiles = pack?.shareVersion?.loader.other?.paths?.length ?? 0;
  const contentCount =
    optional.total > 0
      ? t("packContent.enabledOf", {
          enabled: summary.total - optional.total + optional.enabled,
          total: summary.total,
        })
      : String(summary.total);

  const rows: KeyValueItem[] = [
    {
      id: "loader",
      label: t("versions.loader"),
      value: [loaderInfo.name, state.loaderVersion?.id].filter(Boolean).join(" "),
    },
    {
      id: "version",
      label: t("versions.version"),
      value: state.minecraftVersion?.id ?? "—",
      mono: true,
    },
    {
      id: "content",
      label: t("addVersion.preview.content"),
      value:
        summary.bytes > 0
          ? `${contentCount} · ${formatBytes(summary.bytes, sizes, 0)}`
          : contentCount,
    },
  ];

  if (state.servers.length > 0) {
    rows.push({
      id: "servers",
      label: t("addVersion.preview.servers"),
      value: String(state.servers.length),
    });
  }

  if (extraFiles > 0) {
    rows.push({
      id: "extraFiles",
      label: t("addVersion.preview.extraFiles"),
      value: String(extraFiles),
    });
  }

  if (state.options.trim() !== "") {
    rows.push({
      id: "gameSettings",
      label: t("addVersion.preview.gameSettings"),
      value: "options.txt",
      mono: true,
    });
  }

  if (hasArguments) {
    rows.push({
      id: "arguments",
      label: t("addVersion.preview.arguments"),
      value: t("newInstance.fromPack"),
    });
  }

  rows.push({
    id: "folder",
    label: t("addVersion.preview.folder"),
    value: shortenPath(redact.path(folderPath), 2),
    hint: redact.path(folderPath),
    mono: true,
  });

  const kind = t(`newInstance.packKind.${pack?.kind ?? "file"}`);

  return (
    <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)_20rem] gap-4">
      <div className="flex min-h-0 min-w-0 flex-col gap-3">
        <div className="flex h-8 shrink-0 items-center gap-2 text-body text-muted-foreground">
          {pack?.author && (
            <>
              <AuthorLink
                author={pack.author}
                size={16}
                headClassName="rounded"
                className="max-w-40 shrink-0 text-foreground"
              />
              <span className="shrink-0 text-faint">·</span>
            </>
          )}
          {pack?.provider && (
            <ContentProviderIcon provider={pack.provider} className="size-3.5" />
          )}
          <Hint content={kind} variant="text" truncatedOnly>
            <span className="min-w-0 truncate">{kind}</span>
          </Hint>
          {typeof pack?.downloads === "number" && (
            <Hint content={t("addVersion.preview.installs")}>
              <span className="flex shrink-0 items-center gap-1 tabular-nums">
                <span className="text-faint">·</span>
                <Download className="size-3.5 text-faint" />
                {pack.downloads}
              </span>
            </Hint>
          )}
          {onChangePack && (
            <Button
              variant="ghost"
              size="sm"
              className="ml-auto"
              onClick={onChangePack}
            >
              <Repeat />
              {t("newInstance.changePack")}
            </Button>
          )}
        </div>

        {pack?.description && (
          <p className="max-h-16 shrink-0 overflow-y-auto pr-1 text-body whitespace-pre-line text-muted-foreground select-text">
            {pack.description}
          </p>
        )}

        {!state.minecraftVersion && (
          <div className="flex shrink-0 items-center gap-3">
            <p className="flex min-w-0 flex-1 items-start gap-2 text-body text-foreground">
              <TriangleAlert className="mt-0.5 size-4 shrink-0 text-destructive" />
              <span className="min-w-0">
                {state.packVersionIssue === "catalogFailed"
                  ? t("versions.listLoadError")
                  : t("newInstance.packVersionMissing", {
                      version: state.pack?.importModpack?.version ?? "—",
                      loader: loaderInfo.name,
                    })}
              </span>
            </p>

            {state.packVersionIssue === "catalogFailed" && onRetryVersions && (
              <Button
                size="sm"
                variant="outline"
                disabled={isBusy}
                onClick={onRetryVersions}
              >
                <RotateCw />
                {t("common.retry")}
              </Button>
            )}
          </div>
        )}

        {state.loaderVersionIssue && (
          <div className="flex shrink-0 items-center gap-3">
            <p className="flex min-w-0 flex-1 items-start gap-2 text-body text-foreground">
              <TriangleAlert className="mt-0.5 size-4 shrink-0 text-warning" />
              <span className="min-w-0">
                {t(
                  state.loaderVersionIssue === "missingRequired"
                    ? "addVersion.fromFile.loaderVersionMissing"
                    : "addVersion.fromFile.loaderVersionNotFound",
                )}
              </span>
            </p>

            {state.loaderVersions.length > 0 && (
              <VirtualizedSelect
                className="w-44 shrink-0"
                size="sm"
                aria-label={t("versions.loaderVersion")}
                value={state.loaderVersion?.id ?? ""}
                placeholder={t("versions.loaderVersion")}
                searchPlaceholder={t("common.search")}
                emptyText={t("common.notFound")}
                options={state.loaderVersions.map((item) => ({
                  value: item.id,
                  label: item.id,
                }))}
                onValueChange={onSelectLoaderVersion}
              />
            )}
          </div>
        )}

        <PackContentList
          className="surface-lit"
          icon={PackageOpen}
          title={t("addVersion.preview.content")}
          items={contentItems}
          emptyText={t("newInstance.emptyContent")}
          onToggle={onToggleOptional}
          onToggleInstall={onToggleInstall}
          footer={
            footerText ? (
              <Hint content={footerText} variant="text" truncatedOnly>
                <span className="min-w-0 truncate text-xs text-faint">
                  {footerText}
                </span>
              </Hint>
            ) : undefined
          }
        />
      </div>

      <Panel
        icon={PackagePlus}
        title={t("addVersion.preview.title")}
        bodyClassName="flex flex-col gap-3 overflow-y-auto px-4 pb-3"
      >
        <KeyValue items={rows} />
        {warnings.length > 0 && (
          <ul className="flex flex-col gap-2 border-t border-border pt-3">
            {warnings.map((warning) => (
              <li
                key={warning}
                className="flex items-start gap-2 text-body text-muted-foreground"
              >
                <TriangleAlert className="mt-0.5 size-4 shrink-0 text-warning" />
                <span className="min-w-0">{warning}</span>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}
