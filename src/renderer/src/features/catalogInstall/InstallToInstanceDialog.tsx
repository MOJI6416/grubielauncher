import { useEffect, useMemo, useState } from "react";
import { useAtomValue } from "jotai";
import { useTranslation } from "react-i18next";
import { toast } from "@renderer/utilities/toast";
import { Download, Loader2, PackageCheck, Plus } from "@/components/icons";
import { IProject, ProjectType } from "@/types/ModManager";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Empty,
  EmptyDescription,
  EmptyTitle,
} from "@/components/ui/empty";
import { Hint } from "@renderer/components/Hint";
import { LoaderLabel } from "@renderer/components/Loaders";
import { ContentProviderIcon } from "@renderer/components/ContentProviderIcon";
import { Version } from "@renderer/classes/Version";
import {
  accountAtom,
  consolesMetaAtom,
  settingsAtom,
  versionsAtom,
} from "@renderer/stores/atoms";
import { showFailureToast } from "@renderer/utilities/failures";
import { ignoreFailure } from "@renderer/utilities/ignoreFailure";
import { ProjectIcon } from "@renderer/features/mods/ProjectIcon";
import { displayTitle } from "@renderer/features/mods/titles";
import { InstanceCover } from "@renderer/features/instances/InstanceCover";
import { TranslateToggle } from "@renderer/features/mods/TranslateToggle";
import { useTranslatableText } from "@renderer/features/mods/changelog";
import { instanceKey } from "@renderer/features/instances/selectors";
import { openInstanceScreen } from "@renderer/features/instances/openInstanceScreen";
import { openNewInstance } from "@renderer/features/instances/newInstance";
import type { CatalogInstallRequest } from "./catalogInstallStore";
import {
  INSTALL_BLOCKED,
  commitInstallInto,
  findInInstance,
  findWithoutFile,
  instanceFetchers,
  pickModpackVersion,
  planInstallInto,
} from "./installToInstance";
import { countFeature } from "@renderer/features/usage/usage";

const api = window.api;

type Fit = "checking" | "fits" | "missing";

function groupKey(instance: Version): string {
  return `${instance.version.version.id}|${instance.version.loader.name}`;
}

function lastLaunch(instance: Version): number {
  const value = instance.version.lastLaunch;
  return value ? new Date(value).getTime() || 0 : 0;
}

export function InstallToInstanceDialog({
  request,
  onClose,
}: {
  request: CatalogInstallRequest;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const versions = useAtomValue(versionsAtom);
  const account = useAtomValue(accountAtom);
  const settings = useAtomValue(settingsAtom);
  const consoles = useAtomValue(consolesMetaAtom);

  const [project, setProject] = useState<IProject | null>(
    request.kind === "project" ? request.project : null,
  );
  const [versionId, setVersionId] = useState<string | undefined>(
    request.kind === "project" ? request.versionId : undefined,
  );
  const [failed, setFailed] = useState(false);
  const [fits, setFits] = useState<Record<string, Fit>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [done, setDone] = useState<Set<string>>(new Set());
  const [withoutFile, setWithoutFile] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (request.kind !== "link") return;
    let cancelled = false;

    void (async () => {
      const resolved = await api.modManager
        .resolveCatalogLink(request.link)
        .catch(ignoreFailure);
      if (cancelled) return;
      if (!resolved) {
        setFailed(true);
        return;
      }

      if (
        request.link.target === "modpack" ||
        resolved.project.projectType === ProjectType.MODPACK
      ) {
        const list = await api.modManager
          .getVersions(resolved.project.provider, resolved.project.id, {
            projectType: ProjectType.MODPACK,
            modUrl: resolved.project.url,
          })
          .catch(ignoreFailure);
        if (cancelled) return;
        const version = pickModpackVersion(list ?? [], resolved.versionId);
        if (!version) {
          setFailed(true);
          return;
        }
        onClose();
        openNewInstance({ catalogPack: { project: resolved.project, version } });
        return;
      }

      setProject(resolved.project);
      setVersionId(resolved.versionId);
    })();

    return () => {
      cancelled = true;
    };
  }, [onClose, request]);

  const targets = useMemo(
    () =>
      versions
        .filter(
          (instance) => !instance.version.downloadedVersion,
        )
        .sort((a, b) => lastLaunch(b) - lastLaunch(a)),
    [versions],
  );

  useEffect(() => {
    if (!project) return;
    let cancelled = false;
    const groups = new Map<string, Version>();
    for (const instance of targets) {
      const key = groupKey(instance);
      if (!groups.has(key)) groups.set(key, instance);
    }
    setFits(
      Object.fromEntries([...groups.keys()].map((key) => [key, "checking"])),
    );

    void (async () => {
      for (const [key, instance] of groups) {
        const list = await instanceFetchers(instance)
          .fetchVersions(project)
          .catch(ignoreFailure);
        if (cancelled) return;
        setFits((prev) => ({
          ...prev,
          [key]: list && list.length > 0 ? "fits" : "missing",
        }));
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [project, targets]);

  useEffect(() => {
    if (!project) return;
    let cancelled = false;

    void Promise.all(
      targets.map(async (instance) =>
        (await findWithoutFile(instance, project).catch(ignoreFailure))
          ? instanceKey(instance)
          : null,
      ),
    ).then((keys) => {
      if (!cancelled)
        setWithoutFile(new Set(keys.filter((key) => key !== null)));
    });

    return () => {
      cancelled = true;
    };
  }, [project, targets]);

  const rows = useMemo(() => {
    if (!project) return [];
    const rank = (instance: Version) => {
      const key = instanceKey(instance);
      if (
        done.has(key) ||
        (!withoutFile.has(key) && findInInstance(instance, project))
      )
        return 1;
      return fits[groupKey(instance)] === "missing" ? 2 : 0;
    };
    return [...targets].sort((a, b) => rank(a) - rank(b));
  }, [done, fits, project, targets, withoutFile]);

  const install = async (instance: Version) => {
    if (!project) return;
    const key = instanceKey(instance);
    setBusy(key);
    try {
      const plan = await planInstallInto(
        instance,
        project,
        versionId,
        settings.modUpdateChannel,
      );
      if (plan.status === "already") {
        setDone((prev) => new Set(prev).add(key));
        return;
      }
      if (plan.status === "noVersion") {
        setFits((prev) => ({ ...prev, [groupKey(instance)]: "missing" }));
        return;
      }
      await commitInstallInto(instance, plan.added, settings);
      countFeature("mods.installTo");
      setDone((prev) => new Set(prev).add(key));
      const missing = plan.missingDependencies;
      const missingNames = missing
        .map((item) => displayTitle(item.title))
        .join(", ");
      (missing.length > 0 ? toast.warning : toast.success)(
        t("catalogInstall.installed"),
        {
          subject: instance.version.name,
          description:
            missing.length > 0
              ? t("catalogInstall.dependenciesMissing", { names: missingNames })
              : plan.added.length > 1
                ? t("catalogInstall.withDependencies", {
                    count: plan.added.length - 1,
                  })
                : undefined,
          details:
            missing.length > 0
              ? t("modManager.dependenciesMissing", {
                  names: missingNames,
                  title: displayTitle(project.title),
                })
              : undefined,
          action: {
            label: t("catalogInstall.openInstance"),
            onClick: () =>
              openInstanceScreen(instance, account, { tab: "content" }),
          },
        },
      );
    } catch (error) {
      if (error instanceof Error && error.message === INSTALL_BLOCKED) {
        toast.warning(t("catalogInstall.blocked"), {
          subject: displayTitle(project.title),
          description: t("catalogInstall.blockedHint"),
          action: {
            label: t("catalogInstall.openInstance"),
            onClick: () =>
              openInstanceScreen(instance, account, { tab: "content" }),
          },
        });
        return;
      }
      showFailureToast(t("modManager.failed.install"), error, {
        subject: displayTitle(project.title),
        channels: ["mods:check", "version:save", "modManager:"],
      });
    } finally {
      setBusy(null);
    }
  };

  const title = project ? displayTitle(project.title) : "";
  const description = useTranslatableText(
    project ? `catalog:${project.provider}:${project.id}` : "catalog:none",
    project?.description ?? "",
  );

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent framed className="sm:max-w-lg">
        <DialogHeader className="min-w-0">
          <DialogTitle className="truncate">
            {project
              ? t("catalogInstall.title", { title })
              : t("catalogInstall.loadingTitle")}
          </DialogTitle>
          <DialogDescription>{t("catalogInstall.description")}</DialogDescription>
        </DialogHeader>

        <DialogBody className="flex min-w-0 flex-col gap-3">
          {failed ? (
            <Empty className="gap-2 rounded-xl bg-surface-2 px-3 py-6">
              <EmptyTitle className="text-sm">
                {t("catalogInstall.notFound")}
              </EmptyTitle>
              <EmptyDescription className="text-xs">
                {t("catalogInstall.notFoundHint")}
              </EmptyDescription>
            </Empty>
          ) : !project ? (
            <div className="flex flex-col gap-2">
              <Skeleton className="h-16 w-full rounded-xl" />
              <Skeleton className="h-12 w-full rounded-xl" />
              <Skeleton className="h-12 w-full rounded-xl" />
            </div>
          ) : (
            <>
              <div className="flex min-w-0 items-start gap-3 rounded-xl bg-surface-2 p-3">
                <div className="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-surface-3 text-faint">
                  <ProjectIcon src={project.iconUrl} size={40} />
                </div>
                <div className="flex min-w-0 flex-1 flex-col gap-1">
                  <span className="flex min-w-0 items-center gap-1.5">
                    <ContentProviderIcon
                      provider={project.provider}
                      className="size-3.5 shrink-0 text-faint"
                    />
                    <Hint content={project.title} variant="text" truncatedOnly>
                      <span className="truncate text-sm font-medium text-foreground">
                        {title}
                      </span>
                    </Hint>
                    {project.author?.name && (
                      <span className="min-w-0 shrink truncate text-xs text-faint">
                        {project.author.name}
                      </span>
                    )}
                    {description.canTranslate && (
                      <TranslateToggle
                        className="ml-auto"
                        isTranslated={description.isTranslated}
                        isTranslating={description.isTranslating}
                        onToggle={() => void description.toggle()}
                      />
                    )}
                  </span>
                  {description.text && (
                    <p className="text-xs leading-4 text-muted-foreground">
                      {description.text}
                    </p>
                  )}
                </div>
              </div>

              {rows.length === 0 ? (
                <Empty className="gap-2 rounded-xl bg-surface-2 px-3 py-6">
                  <EmptyDescription className="text-xs">
                    {t("catalogInstall.noInstances")}
                  </EmptyDescription>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      onClose();
                      openNewInstance();
                    }}
                  >
                    <Plus />
                    {t("catalogInstall.createInstance")}
                  </Button>
                </Empty>
              ) : (
                <div role="list" className="flex min-w-0 flex-col gap-0.5">
                  {rows.map((instance) => {
                    const key = instanceKey(instance);
                    const conf = instance.version;
                    const installed =
                      done.has(key) ||
                      (!withoutFile.has(key) &&
                        !!findInInstance(instance, project));
                    const running = consoles.some(
                      (meta) =>
                        meta.versionName === conf.name &&
                        meta.status === "running",
                    );
                    const fit = fits[groupKey(instance)] ?? "checking";

                    return (
                      <div
                        key={key}
                        role="listitem"
                        className="flex h-13 min-w-0 items-center gap-3 rounded-xl px-2 hover:bg-row-hover"
                      >
                        <InstanceCover
                          image={conf.image}
                          folder={instance.versionPath}
                          loader={conf.loader.name}
                          className="size-9 rounded-lg"
                        />
                        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                          <Hint content={conf.name} variant="text" truncatedOnly>
                            <span className="truncate text-sm font-medium text-foreground">
                              {conf.name}
                            </span>
                          </Hint>
                          <span className="flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
                            <LoaderLabel loader={conf.loader.name} />
                            <span className="tabular-nums">{conf.version.id}</span>
                          </span>
                        </div>

                        {installed ? (
                          <span className="flex shrink-0 items-center gap-1 text-xs text-success">
                            <PackageCheck className="size-3.5" />
                            {t("catalogInstall.alreadyThere")}
                          </span>
                        ) : running ? (
                          <span className="shrink-0 text-xs text-muted-foreground">
                            {t("catalogInstall.running")}
                          </span>
                        ) : fit === "missing" ? (
                          <span className="shrink-0 text-xs text-muted-foreground">
                            {t("catalogInstall.noVersion")}
                          </span>
                        ) : (
                          <Button
                            size="xs"
                            variant="outline"
                            className="shrink-0"
                            disabled={busy !== null || fit === "checking"}
                            onClick={() => void install(instance)}
                          >
                            {busy === key || fit === "checking" ? (
                              <Loader2 className="animate-spin" />
                            ) : (
                              <Download />
                            )}
                            {t("catalogInstall.install")}
                          </Button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </DialogBody>

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            {t("common.close")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
