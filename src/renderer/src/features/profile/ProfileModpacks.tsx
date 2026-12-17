import { useCallback, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useAtomValue } from "jotai";
import { toast } from "@renderer/utilities/toast";
import {
  AlertTriangle,
  Boxes,
  CalendarClock,
  ChevronRight,
  Download,
  EyeOff,
  ImageOff,
  Link2,
  Loader2,
  PackagePlus,
  RefreshCw,
  Share2,
  ShieldAlert,
  Trash2,
  Info,
  Package,
  PackageCheck,
} from "@/components/icons";
import { Button } from "@/components/ui/button";
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuTrigger,
} from "@/components/ui/context-menu";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
} from "@/components/ui/empty";
import { ListSkeleton } from "@renderer/components/ListSkeleton";
import { RemovalItem, RemovalList } from "@renderer/components/RemovalCollapse";
import { formatNumber } from "@renderer/utilities/numbers";
import { IModpack } from "@/types/Backend";
import { IUser } from "@/types/IUser";
import { accountAtom, networkAtom, versionsAtom } from "@renderer/stores/atoms";
import { openNewInstance } from "@renderer/features/instances/newInstance";
import { instanceKey } from "@renderer/features/instances/selectors";
import { navigate } from "@renderer/navigation/navigate";
import { isOwner } from "@renderer/utilities/versionPure";
import { buildPackShareUrl } from "@renderer/utilities/packShare";
import { showFailureToast } from "@renderer/utilities/failures";
import { formatDay, formatRelative } from "@renderer/utilities/date";
import { Confirmation } from "@renderer/components/Modals/Confirmation";
import { Hint } from "@renderer/components/Hint";
import { Panel } from "@renderer/components/layout/Panel";
import { useOwnModpacks } from "./useProfileData";
import { packShareCode, publishedShareCodes } from "./ownPacks";
import { copyWithFeedback } from "@renderer/utilities/copyFeedback";
import { countFeature } from "@renderer/features/usage/usage";

const api = window.api;

const LOADER_TEXT: Record<string, string> = {
  vanilla: "text-loader-vanilla",
  forge: "text-loader-forge",
  neoforge: "text-loader-neoforge",
  fabric: "text-loader-fabric",
  quilt: "text-loader-quilt",
  "legacy-fabric": "text-loader-legacy-fabric",
  babric: "text-loader-babric",
  ornithe: "text-loader-ornithe",
  "bta-babric": "text-loader-bta",
  foxloader: "text-loader-foxloader",
  cleanroom: "text-loader-cleanroom",
};

export function ProfileModpacks({ user }: { user: IUser }) {
  const { t } = useTranslation();
  const account = useAtomValue(accountAtom);
  const isBackendOnline = useAtomValue(networkAtom);

  const modpacks = useOwnModpacks(true);
  const [pending, setPending] = useState<IModpack | null>(null);
  const [isDeleting, setDeleting] = useState(false);

  const bannedDay = user.publishBannedAt
    ? formatDay(new Date(user.publishBannedAt))
    : "";
  const bannedSince = bannedDay
    ? t("ownModpacks.publishBannedSince", { date: bannedDay })
    : "";

  const list = useMemo(() => {
    const items = modpacks.data ?? [];
    return [...items].sort(
      (a, b) =>
        b.downloads - a.downloads ||
        new Date(b.lastUpdate).getTime() - new Date(a.lastUpdate).getTime(),
    );
  }, [modpacks.data]);

  const isLoading = modpacks.isPending && modpacks.fetchStatus !== "idle";
  const isListKnown = modpacks.isSuccess;

  const listKeys = useMemo(
    () => new Set(list.map((modpack) => modpack._id)),
    [list],
  );

  const totalDownloads = useMemo(
    () => list.reduce((sum, modpack) => sum + (modpack.downloads || 0), 0),
    [list],
  );

  const handleDelete = useCallback(async () => {
    if (!account?.accessToken || !pending) return;

    setDeleting(true);
    try {
      const result = await api.backend.deleteModpack(
        account.accessToken,
        pending._id,
      );

      if (!result) {
        showFailureToast(t("ownModpacks.deleteError"), undefined, {
          subject: pending.conf.name,
          channels: ["backend:deleteModpack"],
        });
        return;
      }

      countFeature("modpack.unpublish");
      toast.success(t("ownModpacks.deleted"), { subject: pending.conf.name });
      await modpacks.refetch();
    } catch (error) {
      showFailureToast(t("ownModpacks.deleteError"), error, {
        subject: pending.conf.name,
      });
    } finally {
      setDeleting(false);
      setPending(null);
    }
  }, [account, pending, modpacks, t]);

  return (
    <>
      <div className="flex h-full min-h-0 flex-col gap-3">
        {user.publishBanned && (
          <div className="surface-lit flex shrink-0 items-start gap-2 rounded-xl bg-surface-2 px-3 py-2 text-xs text-warning">
            <ShieldAlert className="mt-px size-4 shrink-0 text-warning" />
            <div className="grid min-w-0 gap-0.5">
              <p className="min-w-0">
                {t("ownModpacks.publishBanned")}
                {bannedSince && (
                  <span className="ml-1.5 opacity-70">{bannedSince}</span>
                )}
              </p>
              {user.publishBanReason && (
                <Hint content={user.publishBanReason} variant="text">
                  <p className="min-w-0 truncate text-foreground">
                    {t("ownModpacks.publishBanReason", {
                      reason: user.publishBanReason,
                    })}
                  </p>
                </Hint>
              )}
            </div>
          </div>
        )}

        <Panel
          icon={PackageCheck}
          title={t("ownModpacks.published", {
            value: isListKnown ? formatNumber(list.length) : "—",
          })}
          className="shrink-0"
          bodyClassName="px-4 pb-4"
          action={
            <>
              <span className="mr-1 text-xs whitespace-nowrap text-muted-foreground tabular-nums">
                {t("ownModpacks.totalDownloads", {
                  value: isListKnown ? formatNumber(totalDownloads) : "—",
                })}
              </span>
              <Hint content={t("common.refresh")}>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  disabled={modpacks.isFetching || !isBackendOnline}
                  aria-label={t("common.refresh")}
                  onClick={() => void modpacks.refetch()}
                >
                  <RefreshCw
                    className={modpacks.isFetching ? "animate-spin" : ""}
                  />
                </Button>
              </Hint>
            </>
          }
        >
          <div className="-mr-1 max-h-52 min-h-0 overflow-y-auto pr-1">
            {isLoading ? (
              <ListSkeleton
                rows={3}
                rowClassName="h-14"
                iconClassName="size-10 rounded-lg"
              />
            ) : !isBackendOnline ? (
              <PacksEmpty
                icon={AlertTriangle}
                text={t("app.backendUnavailable")}
              />
            ) : modpacks.isError ? (
              <PacksEmpty
                icon={AlertTriangle}
                text={t("ownModpacks.loadError")}
                action={
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => void modpacks.refetch()}
                  >
                    {t("common.retry")}
                  </Button>
                }
              />
            ) : list.length === 0 ? (
              <PacksEmpty icon={Boxes} text={t("ownModpacks.noModpacks")} />
            ) : (
              <div className="grid gap-1.5">
                <RemovalList sourceKeys={listKeys}>
                  {list.map((modpack) => (
                    <RemovalItem key={modpack._id} itemKey={modpack._id}>
                      <ModpackRow
                        modpack={modpack}
                        isBusy={isDeleting && pending?._id === modpack._id}
                        onDelete={() => setPending(modpack)}
                      />
                    </RemovalItem>
                  ))}
                </RemovalList>
              </div>
            )}
          </div>
        </Panel>

        <UnpublishedPanel published={list} isKnown={isListKnown} />

        <PublishingHints />
      </div>

      {pending && (
        <Confirmation
          title={t("ownModpacks.deleteQuestion", {
            name: pending.conf.name,
          })}
          reversible={false}
          content={[{ text: t("ownModpacks.deleteLoss") }]}
          buttons={[
            {
              text: t("common.cancel"),
              color: "secondary",
              onClick: () => setPending(null),
            },
            {
              text: t("ownModpacks.deleteAction"),
              color: "danger",
              loading: isDeleting,
              onClick: handleDelete,
            },
          ]}
          onClose={() => setPending(null)}
        />
      )}
    </>
  );
}

function UnpublishedPanel({
  published,
  isKnown,
}: {
  published: IModpack[];
  isKnown: boolean;
}) {
  const { t } = useTranslation();
  const account = useAtomValue(accountAtom);
  const versions = useAtomValue(versionsAtom);

  const own = useMemo(
    () =>
      versions.filter((version) =>
        isOwner(
          version.version.owner,
          account ?? undefined,
          version.version.ownerId,
        ),
      ),
    [versions, account],
  );

  const candidates = useMemo(() => {
    const shared = publishedShareCodes(published);

    return own
      .filter((version) => {
        const code = version.version.shareCode;
        return !code || !shared.has(code);
      })
      .map((version) => ({
        key: instanceKey(version),
        name: version.version.name,
        loader: version.version.loader?.name ?? "vanilla",
        mc: version.version.version?.id ?? "",
      }));
  }, [published, own]);

  const emptyText = !isKnown
    ? t("ownModpacks.notPublishedUnknown")
    : versions.length === 0
      ? t("ownModpacks.notPublishedNoInstances")
      : own.length === 0
        ? t("ownModpacks.notPublishedNoOwn")
        : t("ownModpacks.notPublishedEmpty");

  return (
    <Panel
      icon={Package}
      title={t("ownModpacks.notPublished")}
      className="flex-auto"
      bodyClassName="flex min-h-0 flex-col px-4 pb-4"
      action={
        <span className="text-xs whitespace-nowrap tabular-nums text-faint">
          {isKnown ? candidates.length : "—"}
        </span>
      }
    >
      {!isKnown || candidates.length === 0 ? (
        <Empty className="min-h-0 px-4 py-2">
          <EmptyDescription className="text-xs">{emptyText}</EmptyDescription>
        </Empty>
      ) : (
        <div className="-mr-1 grid min-h-0 flex-1 content-start gap-1 overflow-y-auto pr-1">
          {candidates.map((candidate) => (
            <Hint key={candidate.key} content={t("ownModpacks.openInstance")}>
              <button
                type="button"
                onClick={() =>
                  navigate({ name: "instance", id: candidate.key })
                }
                className="flex h-9 min-w-0 shrink-0 items-center gap-2.5 rounded-lg bg-surface-1 px-2.5 text-left transition-colors hover:bg-surface-3"
              >
                <Hint content={candidate.name} variant="text" truncatedOnly>
                  <span className="min-w-0 flex-1 truncate text-sm font-medium">
                    {candidate.name}
                  </span>
                </Hint>
                <span
                  className={`shrink-0 text-xs capitalize ${
                    LOADER_TEXT[candidate.loader] ?? "text-faint"
                  }`}
                >
                  {candidate.loader}
                </span>
                <span className="shrink-0 text-xs text-faint tabular-nums">
                  {candidate.mc}
                </span>
                <ChevronRight className="size-3.5 shrink-0 text-faint" />
              </button>
            </Hint>
          ))}
        </div>
      )}
    </Panel>
  );
}

function PublishingHints() {
  const { t } = useTranslation();
  const steps = [
    { icon: Share2, text: t("ownModpacks.helpStep1") },
    { icon: Link2, text: t("ownModpacks.helpStep2") },
    { icon: CalendarClock, text: t("ownModpacks.helpStep3") },
  ];

  return (
    <Panel
      icon={Info}
      title={t("ownModpacks.helpTitle")}
      className="shrink-0"
      bodyClassName="grid grid-cols-3 gap-2 px-4 pb-4"
    >
      {steps.map((step, index) => (
        <div
          key={index}
          className="flex min-w-0 items-start gap-2 rounded-lg bg-surface-1 p-2"
        >
          <step.icon className="mt-0.5 size-3.5 shrink-0 text-faint" />
          <p className="min-w-0 text-xs leading-snug text-muted-foreground">
            {step.text}
          </p>
        </div>
      ))}
    </Panel>
  );
}

function PacksEmpty({
  icon: Icon,
  text,
  action,
}: {
  icon: typeof Boxes;
  text: string;
  action?: React.ReactNode;
}) {
  return (
    <Empty className="h-44 flex-none px-8">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <Icon />
        </EmptyMedia>
        <EmptyDescription>{text}</EmptyDescription>
      </EmptyHeader>
      {action && <EmptyContent>{action}</EmptyContent>}
    </Empty>
  );
}

function ModpackRow({
  modpack,
  isBusy,
  onDelete,
}: {
  modpack: IModpack;
  isBusy: boolean;
  onDelete: () => void;
}) {
  const { t } = useTranslation();
  const isPublic = modpack.isPublic !== false;
  const loader = modpack.conf.loader?.name ?? "vanilla";
  const copyLink = () =>
    void copyWithFeedback(
      buildPackShareUrl(modpack.shortCode || packShareCode(modpack)),
    );

  return (
    <ContextMenu>
      <ContextMenuTrigger asChild>
        <div className="flex h-14 min-w-0 items-center gap-3 rounded-lg bg-surface-1 px-2.5 data-[state=open]:bg-surface-3">
          <div className="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-surface-3">
            {modpack.conf.image ? (
              <img
                src={modpack.conf.image}
                width={40}
                height={40}
                loading="lazy"
                className="size-full object-cover"
                alt=""
              />
            ) : (
              <ImageOff className="size-4 text-faint" />
            )}
          </div>

          <div className="grid min-w-0 flex-1 gap-0.5">
            <Hint content={modpack.conf.name} variant="text" truncatedOnly>
              <p className="truncate text-sm font-medium">
                {modpack.conf.name}
              </p>
            </Hint>
            <div className="flex min-w-0 items-center gap-2 text-xs text-faint">
              <span
                className={`shrink-0 capitalize ${LOADER_TEXT[loader] ?? "text-faint"}`}
              >
                {loader}
              </span>
              <span className="shrink-0 tabular-nums">
                {modpack.conf.version?.id}
              </span>
              <Hint
                content={formatDay(new Date(modpack.lastUpdate))}
                variant="text"
              >
                <span className="min-w-0 truncate">
                  {t("ownModpacks.updated", {
                    when: formatRelative(new Date(modpack.lastUpdate)),
                  })}
                </span>
              </Hint>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {!isPublic && (
              <Hint content={t("ownModpacks.notListedHint")}>
                <span className="flex items-center gap-1 rounded-lg bg-surface-3 px-1.5 py-0.5 text-xs text-muted-foreground">
                  <EyeOff className="size-3" />
                  {t("ownModpacks.notListed")}
                </span>
              </Hint>
            )}
            <Hint content={t("ownModpacks.downloads")}>
              <span className="flex items-center gap-1 text-xs whitespace-nowrap tabular-nums text-muted-foreground">
                <Download className="size-3.5" />
                {formatNumber(modpack.downloads ?? 0)}
              </span>
            </Hint>
          </div>

          <div className="flex shrink-0 items-center gap-1">
            <Hint content={t("ownModpacks.copyLink")}>
              <Button
                variant="outline"
                size="icon-xs"
                aria-label={t("ownModpacks.copyLink")}
                onClick={copyLink}
              >
                <Link2 />
              </Button>
            </Hint>
            <Hint content={t("ownModpacks.addToLauncher")}>
              <Button
                variant="outline"
                size="icon-xs"
                aria-label={t("ownModpacks.addToLauncher")}
                onClick={() => openNewInstance({ modpack })}
              >
                <PackagePlus />
              </Button>
            </Hint>
            <Hint content={isBusy ? undefined : t("ownModpacks.deleteAction")}>
              <Button
                variant="destructive"
                size="icon-xs"
                disabled={isBusy}
                aria-label={t("ownModpacks.deleteAction")}
                onClick={onDelete}
              >
                {isBusy ? <Loader2 className="animate-spin" /> : <Trash2 />}
              </Button>
            </Hint>
          </div>
        </div>
      </ContextMenuTrigger>
      <ContextMenuContent>
        <ContextMenuItem onSelect={copyLink}>
          <Link2 />
          {t("ownModpacks.copyLink")}
        </ContextMenuItem>
        <ContextMenuItem onSelect={() => openNewInstance({ modpack })}>
          <PackagePlus />
          {t("ownModpacks.addToLauncher")}
        </ContextMenuItem>
        <ContextMenuSeparator />
        <ContextMenuItem
          variant="destructive"
          disabled={isBusy}
          onSelect={onDelete}
        >
          <Trash2 />
          {t("ownModpacks.deleteAction")}
        </ContextMenuItem>
      </ContextMenuContent>
    </ContextMenu>
  );
}
