import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import { useAtomValue } from "jotai";
import { useTranslation } from "react-i18next";
import {
  ArrowRightLeft,
  Box,
  Copy,
  FolderOpen,
  Loader2,
  Trash,
} from "@/components/icons";
import { toast } from "sonner";
import {
  ISchematicDetails,
  ISchematicFile,
  SchematicFormat,
  SchematicInspectResult,
} from "@/types/Schematic";
import { Version } from "@renderer/classes/Version";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@/components/ui/empty";
import { Hint } from "@renderer/components/Hint";
import { HelpHint } from "@renderer/components/layout/HelpHint";
import { LocalErrorBoundary } from "@renderer/components/LocalErrorBoundary";
import { RemovalItem, RemovalList } from "@renderer/components/RemovalCollapse";
import { versionsAtom } from "@renderer/stores/atoms";
import { formatBytes } from "@renderer/utilities/file";
import { formatDate, formatRelative } from "@renderer/utilities/date";
import { formatNumber } from "@renderer/utilities/numbers";
import { showFailureToast } from "@renderer/utilities/failures";
import { ignoreFailure } from "@renderer/utilities/ignoreFailure";
import { removeWithUndo } from "@renderer/utilities/removeWithUndo";
import { useInstanceDataRevision } from "@renderer/features/instances/instanceRevision";
import { countFeature } from "@renderer/features/usage/usage";
import { MaterialsList } from "./schematic3d/MaterialsList";
import { useBlockInfo } from "./schematic3d/blockInfo";
import { useSchematicThumbnail } from "./schematic3d/thumbnails";
import { SearchField } from "@renderer/components/SearchField";
import { cn } from "@/lib/utils";
import { WorldRowsSkeleton } from "./WorldsSkeleton";

const api = window.api;

const SchematicViewer = lazy(() =>
  import("./schematic3d/SchematicViewer").then((module) => ({
    default: module.SchematicViewer,
  })),
);

const FORMAT_LABELS: Record<Exclude<SchematicFormat, "structure">, string> = {
  litematic: "Litematica",
  sponge: "Sponge",
  mcedit: "MCEdit",
};

export type SchematicsStatus = "loading" | "ready";

export function useSchematics(version: Version | undefined) {
  const revision = useInstanceDataRevision();
  const [files, setFiles] = useState<ISchematicFile[]>([]);
  const [status, setStatus] = useState<SchematicsStatus>("loading");
  const request = useRef(0);

  const reload = useCallback(async () => {
    const id = ++request.current;
    if (!version) {
      setFiles([]);
      setStatus("ready");
      return;
    }
    const list = await api.schematics
      .list(version.versionPath)
      .catch(ignoreFailure);
    if (id !== request.current) return;
    setFiles(list ?? []);
    setStatus("ready");
  }, [version]);

  useEffect(() => {
    void reload();
  }, [reload, revision]);

  useEffect(() => {
    const onFocus = () => void reload();
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [reload]);

  return { files, setFiles, status, reload };
}

function useFormatLabel() {
  const { t } = useTranslation();
  return (format: SchematicFormat) =>
    format === "structure" ? t("schematics.structure") : FORMAT_LABELS[format];
}

export function SchematicsView({
  version,
  files,
  status,
  header,
  onRemoved,
  onRestored,
}: {
  version: Version;
  files: ISchematicFile[];
  status: SchematicsStatus;
  header: ReactNode;
  onRemoved: (file: ISchematicFile) => void;
  onRestored: () => void;
}) {
  const { t, i18n } = useTranslation();
  const locale = i18n.resolvedLanguage || i18n.language;
  const formatLabel = useFormatLabel();
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<string | null>(null);
  const folder = api.path.join(version.versionPath, "schematics");

  useEffect(() => {
    void api.fs.ensure(folder).catch(ignoreFailure);
  }, [folder]);

  const sizeLabels = [
    t("sizes.0"),
    t("sizes.1"),
    t("sizes.2"),
    t("sizes.3"),
    t("sizes.4"),
  ];

  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return needle
      ? files.filter((file) => file.relativePath.toLowerCase().includes(needle))
      : files;
  }, [files, query]);
  const paths = useMemo(() => new Set(files.map((file) => file.path)), [files]);

  const current =
    visible.find((file) => file.path === selected) ?? visible[0] ?? null;

  const remove = useCallback(
    (file: ISchematicFile) =>
      removeWithUndo({
        target: file.path,
        parkDir: version.versionPath,
        title: t("schematics.deleted"),
        description: file.fileName,
        failTitle: t("schematics.deleteError"),
        onRemoved: () => onRemoved(file),
        onRestored,
      }),
    [onRemoved, onRestored, t, version.versionPath],
  );

  const openFolder = async (target?: ISchematicFile) => {
    try {
      if (target) {
        await api.shell.showItemInFolder(target.path);
        return;
      }
      if (!(await api.fs.ensure(folder))) {
        throw new Error(`Could not create ${folder}`);
      }
      await api.shell.openPath(folder);
    } catch (error) {
      showFailureToast(t("schematics.openFolderError"), error, {
        channels: ["fs:ensure", "shell:"],
      });
    }
  };

  return (
    <div className="grid h-full min-h-0 grid-cols-[17rem_minmax(0,1fr)] gap-3">
      <div className="surface-lit flex min-h-0 flex-col gap-2 rounded-xl bg-surface-2 p-2">
        {header}

        <SearchField
          inputClassName="text-body"
          value={query}
          placeholder={t("schematics.search")}
          aria-label={t("schematics.search")}
          onValueChange={setQuery}
        />

        <div className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto">
          {status === "loading" ? (
            <WorldRowsSkeleton />
          ) : visible.length === 0 ? (
            files.length > 0 && (
              <p className="px-2 py-3 text-body text-muted-foreground">
                {t("schematics.notFound")}
              </p>
            )
          ) : (
            <div
              role="listbox"
              tabIndex={0}
              aria-label={t("schematics.title")}
              className="flex flex-col gap-0.5 pr-1 outline-none"
              onKeyDown={(event) => {
                if (!current) return;
                if (event.key === "Delete") {
                  event.preventDefault();
                  void remove(current);
                  return;
                }
                if (event.key !== "ArrowDown" && event.key !== "ArrowUp")
                  return;
                event.preventDefault();
                const index = visible.indexOf(current);
                const next =
                  visible[
                    Math.max(
                      0,
                      Math.min(
                        visible.length - 1,
                        index + (event.key === "ArrowDown" ? 1 : -1),
                      ),
                    )
                  ];
                if (next) setSelected(next.path);
              }}
            >
              <RemovalList sourceKeys={paths}>
                {visible.map((file, index) => (
                  <RemovalItem key={file.path} itemKey={file.path}>
                    <button
                      type="button"
                      role="option"
                      aria-selected={file === current}
                      style={{ "--wave-index": index } as CSSProperties}
                      onClick={() => setSelected(file.path)}
                      className="flex h-13 w-full min-w-0 shrink-0 items-center gap-3 rounded-lg px-2 text-left transition-colors hover:bg-row-hover aria-selected:bg-row-selected"
                    >
                      <SchematicThumb
                        file={file}
                        versionPath={version.versionPath}
                        className="size-9 rounded-md"
                        iconClassName="size-4"
                      />
                      <span className="flex min-w-0 flex-1 flex-col">
                        <Hint content={file.name} variant="text" truncatedOnly>
                          <span className="truncate text-body font-medium">
                            {file.name}
                          </span>
                        </Hint>
                        <span className="flex min-w-0 items-center gap-1 text-xs text-muted-foreground">
                          <span className="shrink-0">
                            {formatLabel(file.format)}
                          </span>
                          <span aria-hidden>·</span>
                          <span className="shrink-0 tabular-nums">
                            {formatBytes(file.size, sizeLabels, 1)}
                          </span>
                          <span aria-hidden>·</span>
                          <span className="min-w-0 truncate">
                            {formatRelative(new Date(file.modifiedAt))}
                          </span>
                        </span>
                      </span>
                    </button>
                  </RemovalItem>
                ))}
              </RemovalList>
            </div>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <Button
            variant="ghost"
            size="sm"
            className="min-w-0 flex-1 justify-start px-2 text-muted-foreground"
            onClick={() => void openFolder()}
          >
            <FolderOpen />
            <Hint
              content={t("schematics.openFolder")}
              variant="text"
              truncatedOnly
            >
              <span className="truncate">{t("schematics.openFolder")}</span>
            </Hint>
          </Button>
        </div>
      </div>

      {current ? (
        <SchematicDetail
          key={`${current.path}:${current.modifiedAt}`}
          file={current}
          version={version}
          locale={locale}
          onDelete={() => void remove(current)}
          onShowInFolder={() => void openFolder(current)}
          onMoved={() => onRemoved(current)}
        />
      ) : files.length === 0 && status !== "loading" ? (
        <Empty className="h-full rounded-xl bg-surface-2">
          <EmptyHeader>
            <EmptyTitle>{t("schematics.empty")}</EmptyTitle>
            <EmptyDescription>{t("schematics.emptyHint")}</EmptyDescription>
          </EmptyHeader>
          <Button variant="outline" size="sm" onClick={() => void openFolder()}>
            <FolderOpen />
            {t("schematics.openFolder")}
          </Button>
        </Empty>
      ) : status === "loading" ? (
        <SchematicDetailSkeleton />
      ) : (
        <div className="h-full rounded-xl bg-surface-2" />
      )}
    </div>
  );
}

function SchematicThumb({
  file,
  versionPath,
  className,
  iconClassName,
}: {
  file: ISchematicFile;
  versionPath: string;
  className: string;
  iconClassName: string;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const [visible, setVisible] = useState(false);
  const url = useSchematicThumbnail(file, versionPath, visible);

  useEffect(() => {
    const element = ref.current;
    if (!element || visible) return;
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) setVisible(true);
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [visible]);

  return (
    <span
      ref={ref}
      className={`flex shrink-0 items-center justify-center overflow-hidden bg-surface-3 text-faint ${className}`}
    >
      {url ? (
        <img
          src={url}
          alt=""
          draggable={false}
          className="size-full object-contain"
        />
      ) : (
        <Box className={iconClassName} />
      )}
    </span>
  );
}

function SchematicDetail({
  file,
  version,
  locale,
  onDelete,
  onShowInFolder,
  onMoved,
}: {
  file: ISchematicFile;
  version: Version;
  locale: string;
  onDelete: () => void;
  onShowInFolder: () => void;
  onMoved: () => void;
}) {
  const { t } = useTranslation();
  const formatLabel = useFormatLabel();
  const [result, setResult] = useState<SchematicInspectResult | null>(null);
  const [paletteIds, setPaletteIds] = useState<string[]>([]);
  const [focusId, setFocusId] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void api.schematics
      .inspect(file.path)
      .catch(ignoreFailure)
      .then((next) => {
        if (!cancelled) {
          setResult(next ?? { ok: false, error: "unreadable" });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [file.path]);

  const details = result?.ok ? result.details : null;
  const title =
    details?.name && details.name !== file.name ? details.name : file.name;
  const blockIds = useMemo(
    () => [...(details?.blocks.map((block) => block.id) ?? []), ...paletteIds],
    [details, paletteIds],
  );
  const blockInfo = useBlockInfo(version.versionPath, blockIds);

  return (
    <div className="surface-lit flex min-h-0 flex-col overflow-hidden rounded-xl bg-surface-2">
      <div className="flex shrink-0 items-center gap-3 px-4 pt-4 pb-3">
        <SchematicThumb
          file={file}
          versionPath={version.versionPath}
          className="size-12 rounded-lg"
          iconClassName="size-5"
        />

        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <Hint content={title} variant="text" truncatedOnly>
            <p className="truncate text-base font-semibold">{title}</p>
          </Hint>
          <div className="flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
            <span className="shrink-0">
              {formatLabel(file.format)}
              {file.folder === "worldedit" && " · WorldEdit"}
            </span>
            <span aria-hidden>·</span>
            <Hint content={file.relativePath} variant="text" truncatedOnly>
              <span className="min-w-0 truncate font-mono">
                {file.relativePath}
              </span>
            </Hint>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <TransferMenu file={file} version={version} onMoved={onMoved} />
          <Hint content={t("schematics.showInFolder")}>
            <Button
              variant="outline"
              size="icon-sm"
              aria-label={t("schematics.showInFolder")}
              onClick={onShowInFolder}
            >
              <FolderOpen />
            </Button>
          </Hint>
          <Hint content={t("common.delete")}>
            <Button
              variant="outline"
              size="icon-sm"
              className="hover:text-destructive"
              aria-label={t("common.delete")}
              onClick={onDelete}
            >
              <Trash />
            </Button>
          </Hint>
        </div>
      </div>

      <div className="flex min-h-0 flex-1 flex-col gap-3 px-4 pb-4">
        {result === null ? (
          <SchematicBodySkeleton />
        ) : !details ? (
          <Empty className="h-full rounded-xl bg-surface-1">
            <EmptyHeader>
              <EmptyTitle>{t("schematics.unreadable")}</EmptyTitle>
              <EmptyDescription>
                {t(
                  `schematics.errors.${result.ok ? "unreadable" : result.error}`,
                )}
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          <>
            <SchematicFacts details={details} file={file} locale={locale} />
            <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)_16rem] gap-2">
              <LocalErrorBoundary
                key={file.path}
                fallback={
                  <Empty className="h-full rounded-xl bg-surface-1">
                    <EmptyHeader>
                      <EmptyTitle>{t("schematics.viewer.failed")}</EmptyTitle>
                      <EmptyDescription>
                        {t("schematics.viewer.crashedHint")}
                      </EmptyDescription>
                    </EmptyHeader>
                  </Empty>
                }
              >
                <Suspense fallback={<SchematicViewerSkeleton />}>
                  <SchematicViewer
                    file={file}
                    versionPath={version.versionPath}
                    info={blockInfo.get}
                    onPick={setFocusId}
                    onPalette={setPaletteIds}
                  />
                </Suspense>
              </LocalErrorBoundary>
              <MaterialsList
                title={title}
                blocks={details.blocks}
                info={blockInfo.get}
                focusId={focusId}
                emptyText={
                  details.blockCount === null
                    ? t("schematics.tooBigToCount")
                    : t("schematics.noBlocks")
                }
              />
            </div>
          </>
        )}
      </div>
    </div>
  );
}

const MATERIAL_WIDTHS = ["w-3/5", "w-2/5", "w-1/2", "w-2/3", "w-1/3", "w-1/2"];

function SchematicViewerSkeleton() {
  const { t } = useTranslation();

  return (
    <div
      aria-busy
      className="relative flex min-h-0 flex-1 flex-col items-center justify-center gap-2 overflow-hidden rounded-xl bg-surface-1"
    >
      <Skeleton className="size-24 rounded-xl" />
      <span className="text-xs text-faint">
        {t("schematics.viewer.loading")}
      </span>
    </div>
  );
}

function MaterialsSkeleton() {
  const { t } = useTranslation();

  return (
    <section className="flex min-h-0 flex-col overflow-hidden rounded-xl bg-surface-1">
      <header className="flex h-10 shrink-0 items-center gap-1.5 pr-1.5 pl-3">
        <span className="min-w-0 flex-1 truncate text-sm font-semibold">
          {t("schematics.materials.title")}
        </span>
        <Skeleton className="h-2.5 w-12 shrink-0 rounded" />
        <Skeleton className="size-8 shrink-0 rounded-lg" />
        <Skeleton className="size-8 shrink-0 rounded-lg" />
      </header>

      <div className="shrink-0 px-1.5 pb-1">
        <Skeleton className="h-8 w-full rounded-lg" />
      </div>

      <div className="flex min-h-0 flex-1 flex-col overflow-hidden p-1">
        {MATERIAL_WIDTHS.map((width, index) => (
          <div
            key={index}
            className="flex h-10 min-w-0 shrink-0 items-center gap-2 px-1.5"
          >
            <Skeleton className="size-5 shrink-0 rounded-sm" />
            <span className="flex min-w-0 flex-1">
              <Skeleton className={cn("h-3 rounded", width)} />
            </span>
            <Skeleton className="h-2.5 w-10 shrink-0 rounded" />
          </div>
        ))}
      </div>
    </section>
  );
}

function SchematicBodySkeleton() {
  const { t } = useTranslation();
  const labels = [
    t("schematics.size"),
    t("schematics.blocks"),
    t("schematics.blockTypes"),
  ];

  return (
    <>
      <div className="flex h-5 min-w-0 shrink-0 items-center gap-4 text-body">
        {labels.map((label) => (
          <span key={label} className="flex min-w-0 items-center gap-1.5">
            <span className="shrink-0 text-muted-foreground">{label}</span>
            <Skeleton className="h-3 w-12 rounded" />
          </span>
        ))}
        <Skeleton className="h-3 w-20 shrink-0 rounded" />
      </div>
      <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)_16rem] gap-2">
        <SchematicViewerSkeleton />
        <MaterialsSkeleton />
      </div>
    </>
  );
}

function SchematicDetailSkeleton() {
  return (
    <div
      aria-busy
      className="surface-lit flex min-h-0 flex-col overflow-hidden rounded-xl bg-surface-2"
    >
      <div className="flex shrink-0 items-center gap-3 px-4 pt-4 pb-3">
        <Skeleton className="size-12 shrink-0 rounded-lg" />
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <div className="flex h-6 items-center">
            <Skeleton className="h-3.5 w-40 rounded" />
          </div>
          <div className="flex h-4 items-center">
            <Skeleton className="h-2.5 w-56 rounded" />
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <Skeleton className="h-8 w-28 rounded-lg" />
          <Skeleton className="size-8 rounded-lg" />
          <Skeleton className="size-8 rounded-lg" />
        </div>
      </div>

      <div className="flex min-h-0 flex-1 flex-col gap-3 px-4 pb-4">
        <SchematicBodySkeleton />
      </div>
    </div>
  );
}

function SchematicFacts({
  details,
  file,
  locale,
}: {
  details: ISchematicDetails;
  file: ISchematicFile;
  locale: string;
}) {
  const { t } = useTranslation();
  const nf = (value: number) => formatNumber(value, locale);
  const { x, y, z } = details.size;
  const changed = details.modifiedAt ?? details.createdAt ?? file.modifiedAt;

  const facts = [
    {
      id: "size",
      label: t("schematics.size"),
      value: `${nf(x)} × ${nf(y)} × ${nf(z)}`,
    },
    {
      id: "blocks",
      label: t("schematics.blocks"),
      value: details.blockCount === null ? "—" : nf(details.blockCount),
    },
    {
      id: "types",
      label: t("schematics.blockTypes"),
      value: nf(details.blockTypes),
    },
    ...(details.author
      ? [{ id: "author", label: t("schematics.author"), value: details.author }]
      : []),
  ];

  return (
    <div className="flex min-w-0 shrink-0 items-center gap-4 text-body">
      {facts.map((fact) => (
        <span key={fact.id} className="flex min-w-0 items-baseline gap-1.5">
          <span className="shrink-0 text-muted-foreground">{fact.label}</span>
          <Hint content={fact.value} variant="text" truncatedOnly>
            <span className="min-w-0 truncate font-medium tabular-nums">
              {fact.value}
            </span>
          </Hint>
        </span>
      ))}
      <span className="shrink-0 text-muted-foreground">
        {formatDate(new Date(changed))}
      </span>
      {details.description && <HelpHint content={details.description} />}
    </div>
  );
}

function TransferMenu({
  file,
  version,
  onMoved,
}: {
  file: ISchematicFile;
  version: Version;
  onMoved: () => void;
}) {
  const { t } = useTranslation();
  const versions = useAtomValue(versionsAtom);
  const [busy, setBusy] = useState(false);

  const targets = useMemo(
    () =>
      versions
        .filter(
          (instance) =>
            instance.versionPath !== version.versionPath &&
            !instance.version.downloadedVersion,
        )
        .sort(
          (a, b) =>
            (new Date(b.version.lastLaunch ?? 0).getTime() || 0) -
            (new Date(a.version.lastLaunch ?? 0).getTime() || 0),
        ),
    [version.versionPath, versions],
  );

  const transfer = async (target: Version, mode: "copy" | "move") => {
    setBusy(true);
    try {
      const result = await api.schematics.transfer(
        version.versionPath,
        file.relativePath,
        target.versionPath,
        mode,
      );
      if (!result?.ok) {
        showFailureToast(t("schematics.transferError"), undefined, {
          channels: ["schematics:transfer"],
          fallbackDescription: t(
            `schematics.transferErrors.${result?.error ?? "failed"}`,
          ),
        });
        return;
      }
      countFeature("schematics.transfer");
      toast.success(
        t(mode === "move" ? "schematics.moved" : "schematics.copied", {
          instance: target.version.name,
        }),
        { description: result.relativePath },
      );
      if (mode === "move") onMoved();
    } catch (error) {
      showFailureToast(t("schematics.transferError"), error, {
        channels: ["schematics:transfer"],
      });
    } finally {
      setBusy(false);
    }
  };

  const list = (mode: "copy" | "move") =>
    targets.map((target) => (
      <DropdownMenuItem
        key={target.versionPath}
        onSelect={() => void transfer(target, mode)}
      >
        <Hint content={target.version.name} variant="text" truncatedOnly>
          <span className="min-w-0 max-w-56 truncate">
            {target.version.name}
          </span>
        </Hint>
      </DropdownMenuItem>
    ));

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="outline"
          size="sm"
          disabled={busy || targets.length === 0}
        >
          {busy ? <Loader2 className="animate-spin" /> : <ArrowRightLeft />}
          {t("schematics.transfer")}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-56">
        <DropdownMenuSub>
          <DropdownMenuSubTrigger>
            <ArrowRightLeft />
            <span>{t("schematics.moveTo")}</span>
          </DropdownMenuSubTrigger>
          <DropdownMenuSubContent className="max-h-72">
            {list("move")}
          </DropdownMenuSubContent>
        </DropdownMenuSub>
        <DropdownMenuSub>
          <DropdownMenuSubTrigger>
            <Copy />
            <span>{t("schematics.copyTo")}</span>
          </DropdownMenuSubTrigger>
          <DropdownMenuSubContent className="max-h-72">
            {list("copy")}
          </DropdownMenuSubContent>
        </DropdownMenuSub>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
