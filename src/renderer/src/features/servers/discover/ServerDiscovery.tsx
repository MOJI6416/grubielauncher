import {
  type CSSProperties,
  type ReactNode,
  useEffect,
  useMemo,
  useState,
} from "react";
import { useTranslation } from "react-i18next";
import { useAtomValue } from "jotai";
import { useVirtualizer } from "@tanstack/react-virtual";
import {
  CircleAlert,
  Copy,
  ExternalLink,
  Globe,
  Images,
  Loader2,
  Package,
  RotateCw,
  Search,
  Server as ServerIcon,
  TriangleAlert,
  Users,
} from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { VirtualizedSelect } from "@/components/ui/virtualized-select";
import { cn } from "@/lib/utils";
import type { IVersion as IGameVersion } from "@/types/IVersion";
import type {
  ModrinthServer,
  ModrinthServerImage,
  ModrinthServerSort,
} from "@/types/ModrinthServers";
import { MODRINTH_SERVER_SORTS } from "@/shared/modrinthServers";
import { settingsAtom } from "@renderer/stores/atoms";
import { Hint } from "@renderer/components/Hint";
import { RemoteGalleryViewer } from "@renderer/components/mediaViewer/RemoteGalleryViewer";
import { LoaderLabel } from "@renderer/components/Loaders";
import { ListSkeleton } from "@renderer/components/ListSkeleton";
import { useEntranceWave } from "@renderer/utilities/useEntranceWave";
import { copyWithFeedback } from "@renderer/utilities/copyFeedback";
import { formatCompactNumber, formatNumber } from "@renderer/utilities/numbers";
import { ignoreFailure } from "@renderer/utilities/ignoreFailure";
import { SortMenu } from "@renderer/components/SortMenu";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { PingBars, StatusDot } from "../ServerVisuals";
import { useServerStatuses } from "../useServerStatuses";
import {
  type ServerFit,
  type ServerFitInstance,
  compatibilityOf,
  serverFit,
  summarizeVersions,
} from "./serverFit";
import { languageName, languageOptions } from "./serverLanguages";
import {
  type ServerDiscoveryRequest,
  useServerDiscovery,
} from "./useServerDiscovery";
import { countFeature } from "@renderer/features/usage/usage";
import {
  FriendHeads,
  ServerFriendsSection,
  useFriendsByServer,
} from "@renderer/features/friends/ServerFriends";
import { friendsOn } from "@renderer/features/friends/friendsOnServers";

const api = window.api;

const ROW_HEIGHT = 56;

export type DiscoveryType = "compatible" | "all" | "vanilla" | "modpack";

export function ServerDiscovery({
  leading,
  instance,
  initialServer,
  isBusy = false,
  offlineReason = null,
  tone = "inset",
  renderActions,
}: {
  leading?: ReactNode;
  instance?: ServerFitInstance;
  initialServer?: ModrinthServer;
  isBusy?: boolean;
  offlineReason?: string | null;
  tone?: "card" | "inset";
  renderActions: (server: ModrinthServer, fit: ServerFit | null) => ReactNode;
}) {
  const { t } = useTranslation();
  const settings = useAtomValue(settingsAtom);
  const language = settings.lang || "en";
  const friendsByServer = useFriendsByServer();

  const [rawQuery, setRawQuery] = useState(initialServer?.name ?? "");
  const [query, setQuery] = useState(initialServer?.name ?? "");
  const [type, setType] = useState<DiscoveryType>(
    instance ? "compatible" : "all",
  );
  const [gameVersion, setGameVersion] = useState("");
  const [serverLanguage, setServerLanguage] = useState("");
  const [sort, setSort] = useState<ModrinthServerSort>("relevance");
  const [gameVersions, setGameVersions] = useState<IGameVersion[]>([]);
  const [activeId, setActiveId] = useState<string | null>(
    initialServer?.id ?? null,
  );
  const [scrollElement, setScrollElement] = useState<HTMLDivElement | null>(
    null,
  );

  useEffect(() => {
    const timer = setTimeout(() => {
      setQuery(rawQuery);
      if (rawQuery.trim()) countFeature("servers.discover");
    }, 350);
    return () => clearTimeout(timer);
  }, [rawQuery]);

  useEffect(() => {
    let cancelled = false;

    void api.versions
      .getList("vanilla")
      .then((list) => {
        if (!cancelled) setGameVersions(list ?? []);
      })
      .catch(ignoreFailure);

    return () => {
      cancelled = true;
    };
  }, []);

  const isCompatible = type === "compatible" && !!instance;

  const request = useMemo<ServerDiscoveryRequest>(
    () => ({
      query,
      sort,
      language: serverLanguage || undefined,
      ...(isCompatible && instance
        ? { compatible: compatibilityOf(instance) }
        : {
            kind: type === "vanilla" || type === "modpack" ? type : undefined,
            gameVersion: gameVersion || undefined,
          }),
    }),
    [gameVersion, instance, isCompatible, query, serverLanguage, sort, type],
  );

  const discovery = useServerDiscovery(request, !offlineReason);
  const items = discovery.items;
  const active =
    items.find((server) => server.id === activeId) ??
    (initialServer && initialServer.id === activeId ? initialServer : null);

  useEffect(() => {
    if (discovery.isLoading || items.length === 0) return;
    if (activeId && activeId === initialServer?.id) return;
    if (activeId && items.some((server) => server.id === activeId)) return;

    setActiveId(items[0].id);
  }, [activeId, discovery.isLoading, items]);

  const virtualizer = useVirtualizer({
    count: items.length,
    getScrollElement: () => scrollElement,
    estimateSize: () => ROW_HEIGHT,
    overscan: 6,
  });

  const virtualItems = virtualizer.getVirtualItems();
  const isResultWave = useEntranceWave(discovery.isLoading);
  const lastVisible = virtualItems[virtualItems.length - 1]?.index ?? -1;

  useEffect(() => {
    if (!discovery.hasMore || discovery.isLoading || discovery.isLoadingMore) {
      return;
    }
    if (lastVisible < items.length - 4) return;

    discovery.loadMore();
  }, [discovery, items.length, lastVisible]);

  const visibleAddresses = useMemo(
    () =>
      virtualItems
        .map((row) => items[row.index]?.address)
        .filter((address): address is string => !!address),
    [items, virtualItems],
  );
  const statuses = useServerStatuses(visibleAddresses, !offlineReason);

  const languages = useMemo(() => languageOptions(language), [language]);
  const activeFit = active && instance ? serverFit(active, instance) : null;
  const activeStatus = active ? statuses[active.address] : undefined;

  const [galleries, setGalleries] = useState<
    Record<string, ModrinthServerImage[]>
  >({});
  const [isGalleryOpen, setGalleryOpen] = useState(false);
  const activeServerId = active?.id ?? null;
  const hasActiveGallery = activeServerId
    ? activeServerId in galleries
    : false;

  useEffect(() => {
    if (!activeServerId || offlineReason || hasActiveGallery) return;
    let cancelled = false;

    void api.servers
      .discoverGallery(activeServerId)
      .then((images) => {
        if (cancelled || !images) return;
        setGalleries((prev) => ({ ...prev, [activeServerId]: images }));
      })
      .catch(ignoreFailure);

    return () => {
      cancelled = true;
    };
  }, [activeServerId, hasActiveGallery, offlineReason]);

  const activeGallery = activeServerId ? (galleries[activeServerId] ?? []) : [];
  const galleryImages =
    activeGallery.length > 0
      ? activeGallery
      : active?.bannerUrl
        ? [{ url: active.bannerUrl }]
        : [];
  const bannerUrl = active?.bannerUrl ?? activeGallery[0]?.thumbnail ?? null;

  const surface = tone === "card" ? "bg-card" : "bg-surface-1";
  const raised = tone === "card" ? "bg-surface-3" : "bg-surface-2";

  const types: DiscoveryType[] = instance
    ? ["compatible", "all", "vanilla", "modpack"]
    : ["all", "vanilla", "modpack"];

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2.5">
      <div className="flex shrink-0 items-center gap-2">
        {leading}

        <div className="relative min-w-28 flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-faint" />
          <Input
            value={rawQuery}
            disabled={isBusy}
            className="h-8 pr-8 pl-8"
            placeholder={t("servers.discover.search")}
            onChange={(event) => setRawQuery(event.target.value)}
          />
          {discovery.isLoading && (
            <Loader2 className="absolute top-1/2 right-2.5 size-4 -translate-y-1/2 animate-spin text-faint" />
          )}
        </div>

        <Select
          value={type}
          disabled={isBusy}
          onValueChange={(value) => setType(value as DiscoveryType)}
        >
          <SelectTrigger size="sm" className="w-36 shrink-0">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {types.map((value) => (
              <SelectItem key={value} value={value}>
                {t(`servers.discover.type.${value}`)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <div className="w-32 shrink-0">
          <VirtualizedSelect
            size="sm"
            aria-label={t("versions.version")}
            value={
              isCompatible && instance ? instance.gameVersion : gameVersion
            }
            placeholder={t("versions.version")}
            searchPlaceholder={t("common.search")}
            emptyText={t("common.notFound")}
            disabled={isBusy || isCompatible}
            options={
              isCompatible && instance
                ? [{ value: instance.gameVersion, label: instance.gameVersion }]
                : [
                    { value: "", label: t("newInstance.anyVersion") },
                    ...gameVersions.map((item) => ({
                      value: item.id,
                      label: item.id,
                    })),
                  ]
            }
            onValueChange={setGameVersion}
          />
        </div>

        <div className="w-36 shrink-0">
          <VirtualizedSelect
            size="sm"
            aria-label={t("servers.discover.languages")}
            value={serverLanguage}
            placeholder={t("servers.discover.anyLanguage")}
            searchPlaceholder={t("common.search")}
            emptyText={t("common.notFound")}
            disabled={isBusy}
            options={[
              { value: "", label: t("servers.discover.anyLanguage") },
              ...languages,
            ]}
            onValueChange={setServerLanguage}
          />
        </div>

        <SortMenu
          value={sort}
          disabled={isBusy}
          options={MODRINTH_SERVER_SORTS.map((value) => ({
            value,
            label: t(`servers.discover.sort.${value}`),
          }))}
          onChange={setSort}
        />
      </div>

      <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)_20rem] gap-3">
        <section
          className={cn(
            "flex min-h-0 flex-col overflow-hidden rounded-xl border border-border",
            surface,
          )}
        >
          <div
            ref={setScrollElement}
            className="min-h-0 flex-1 overflow-y-auto p-1.5"
          >
            {items.length === 0 && discovery.isLoading && !offlineReason ? (
              <ListSkeleton
                rows={9}
                rowClassName="h-14"
                iconClassName="size-10 rounded-lg"
              />
            ) : items.length === 0 ? (
              <Empty className="h-full border-0 bg-transparent">
                <EmptyHeader>
                  <EmptyMedia variant="icon">
                    {discovery.error || offlineReason ? (
                      <CircleAlert className="text-destructive" />
                    ) : (
                      <Search />
                    )}
                  </EmptyMedia>
                  <EmptyTitle>
                    {offlineReason
                      ? t("shell.offline.internet")
                      : discovery.error
                        ? t("servers.discover.failedTitle")
                        : t("servers.discover.emptyTitle")}
                  </EmptyTitle>
                  <EmptyDescription>
                    {offlineReason ??
                      (discovery.error
                        ? t("servers.discover.failedHintSource")
                        : isCompatible && instance
                          ? t("servers.discover.compatibleEmptyHint", {
                              version: instance.gameVersion,
                            })
                          : t("servers.discover.emptyHint"))}
                  </EmptyDescription>
                </EmptyHeader>
                {discovery.error && !offlineReason ? (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={discovery.reload}
                  >
                    <RotateCw />
                    {t("common.retry")}
                  </Button>
                ) : (
                  isCompatible && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setType("all")}
                    >
                      {t("servers.discover.showAll")}
                    </Button>
                  )
                )}
              </Empty>
            ) : (
              <div
                role="listbox"
                aria-label={t("servers.discover.title")}
                className={cn("relative w-full", isResultWave && "result-wave")}
                style={{ height: `${virtualizer.getTotalSize()}px` }}
              >
                {virtualItems.map((row) => {
                  const server = items[row.index];
                  if (!server) return null;

                  const status = statuses[server.address];
                  const fit = instance ? serverFit(server, instance) : null;

                  return (
                    <button
                      key={server.id}
                      type="button"
                      role="option"
                      aria-selected={activeId === server.id}
                      data-wave-row
                      style={
                        {
                          height: `${row.size}px`,
                          transform: `translateY(${row.start}px)`,
                          "--wave-index": row.index,
                        } as CSSProperties
                      }
                      onClick={() => setActiveId(server.id)}
                      className={cn(
                        "absolute top-0 left-0 flex w-full items-center gap-2.5 rounded-lg px-2 text-left transition-colors hover:bg-row-hover aria-selected:bg-row-selected",
                      )}
                    >
                      <ServerArt
                        server={server}
                        size="size-10"
                        raised={raised}
                      />

                      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                        <span className="flex min-w-0 items-center gap-1.5">
                          <Hint content={server.name} variant="text" truncatedOnly>
                            <span className="min-w-0 truncate text-sm font-medium text-foreground">
                              {server.name}
                            </span>
                          </Hint>
                          {server.content.kind === "modpack" && (
                            <span className="shrink-0 rounded bg-surface-3 px-1.5 text-3xs leading-4 text-muted-foreground">
                              {t("servers.discover.modpack")}
                            </span>
                          )}
                          {fit && fit !== "ready" && (
                            <Hint content={t(`servers.discover.fitShort.${fit}`)}>
                              <TriangleAlert
                                className="size-3 shrink-0 text-warning"
                                aria-label={t(`servers.discover.fitShort.${fit}`)}
                              />
                            </Hint>
                          )}
                        </span>
                        <Hint
                          content={server.summary || server.address}
                          variant="text"
                          truncatedOnly
                        >
                          <span className="truncate text-xs text-muted-foreground">
                            {server.summary || server.address}
                          </span>
                        </Hint>
                      </span>

                      <FriendHeads
                        friends={friendsOn(friendsByServer, server.address)}
                      />

                      <span className="flex shrink-0 flex-col items-end gap-1">
                        <span className="flex items-center gap-1 font-mono text-xs tabular-nums text-foreground">
                          <Users className="size-3 text-faint" />
                          {formatCompactNumber(
                            server.ping?.playersOnline ?? 0,
                            language,
                          )}
                        </span>
                        {status?.state === "pending" || !status ? (
                          <Loader2 className="size-3 animate-spin text-faint" />
                        ) : (
                          <PingBars
                            latencyMs={status.latencyMs}
                            offline={status.state !== "online"}
                          />
                        )}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {discovery.isLoadingMore && (
            <div className="flex h-7 shrink-0 items-center justify-center gap-2 border-t border-border text-2xs text-muted-foreground">
              <Loader2 className="size-3 animate-spin" />
              {t("common.searching")}
            </div>
          )}
        </section>

        <section
          className={cn(
            "flex min-h-0 flex-col overflow-hidden rounded-xl border border-border",
            surface,
          )}
        >
          {!active ? (
            <Empty className="h-full border-0 bg-transparent">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <ServerIcon />
                </EmptyMedia>
                <EmptyDescription>
                  {t("servers.discover.pickHint")}
                </EmptyDescription>
              </EmptyHeader>
            </Empty>
          ) : (
            <>
              <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
                {bannerUrl && (
                  <button
                    type="button"
                    aria-label={t("common.gallery")}
                    className="group relative h-24 w-full shrink-0 overflow-hidden border-b border-border focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
                    onClick={() => setGalleryOpen(true)}
                  >
                    <img
                      src={bannerUrl}
                      alt=""
                      draggable={false}
                      className="size-full object-cover transition-opacity group-hover:opacity-85"
                    />
                    {activeGallery.length > 1 && (
                      <span className="absolute right-2 bottom-2 flex items-center gap-1 rounded-md border border-border bg-surface-1/90 px-1.5 py-0.5 text-3xs text-muted-foreground">
                        <Images className="size-3" />
                        <span className="font-mono tabular-nums">
                          {activeGallery.length}
                        </span>
                      </span>
                    )}
                  </button>
                )}
                {isGalleryOpen && galleryImages.length > 0 && (
                  <RemoteGalleryViewer
                    images={galleryImages}
                    startIndex={0}
                    title={active.name}
                    onClose={() => setGalleryOpen(false)}
                  />
                )}

                <div className="flex shrink-0 items-start gap-2.5 p-2.5">
                  <ServerArt server={active} size="size-12" raised={raised} />

                  <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <Hint content={active.name} variant="text" truncatedOnly>
                      <span className="truncate text-sm font-semibold text-foreground">
                        {active.name}
                      </span>
                    </Hint>
                    <span className="flex min-w-0 items-center gap-1">
                      <StatusDot
                        state={activeStatus?.state ?? "pending"}
                        className="shrink-0"
                      />
                      <Hint
                        content={active.address}
                        variant="text"
                        truncatedOnly
                      >
                        <span className="min-w-0 truncate font-mono text-2xs text-muted-foreground">
                          {active.address}
                        </span>
                      </Hint>
                      <Hint content={t("servers.copyAddress")}>
                        <button
                          type="button"
                          aria-label={t("servers.copyAddress")}
                          onClick={() => void copyWithFeedback(active.address)}
                          className="flex size-5 shrink-0 items-center justify-center rounded text-faint transition-colors hover:bg-surface-3 hover:text-foreground"
                        >
                          <Copy className="size-3" />
                        </button>
                      </Hint>
                    </span>
                  </div>

                  <Hint content={t("servers.discover.openModrinth")}>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      className="size-7 shrink-0"
                      aria-label={t("servers.discover.openModrinth")}
                      onClick={() => void api.shell.openExternal(active.url)}
                    >
                      <ExternalLink className="size-3.5" />
                    </Button>
                  </Hint>
                </div>

                {active.summary && (
                  <p className="shrink-0 px-2.5 pb-2 text-xs leading-snug break-words text-muted-foreground">
                    {active.summary}
                  </p>
                )}

                <ServerContentCard server={active} raised={raised} />

                <ServerFriendsSection
                  groups={friendsByServer}
                  address={active.address}
                  raised={raised}
                  className="px-2.5 pb-2.5"
                />

                {active.categories.length > 0 && (
                  <div className="flex flex-wrap gap-1 px-2.5 pb-2.5">
                    {active.categories.slice(0, 8).map((category) => (
                      <span
                        key={category}
                        className={cn(
                          "rounded-md px-1.5 py-0.5 text-2xs text-muted-foreground",
                          raised,
                        )}
                      >
                        {t(`servers.discover.categories.${category}`, {
                          defaultValue: category,
                        })}
                      </span>
                    ))}
                  </div>
                )}

                <dl className="mt-auto divide-y divide-border/60 border-t border-border/60">
                  {[
                    {
                      key: "online",
                      label: t("servers.discover.online"),
                      value: active.ping
                        ? `${formatCount(active.ping.playersOnline, language)}/${formatCount(active.ping.playersMax, language)}`
                        : null,
                    },
                    {
                      key: "ping",
                      label: t("servers.discover.ping"),
                      value:
                        activeStatus?.state === "online" &&
                        activeStatus.latencyMs !== undefined
                          ? `${activeStatus.latencyMs} ${t("servers.ms")}`
                          : activeStatus?.state === "offline"
                            ? t("servers.discover.pingOffline")
                            : null,
                    },
                    {
                      key: "plays",
                      label: t("servers.discover.plays"),
                      value: active.verifiedPlays
                        ? formatCompactNumber(active.verifiedPlays, language)
                        : null,
                    },
                    {
                      key: "follows",
                      label: t("servers.discover.follows"),
                      value: active.follows
                        ? formatCompactNumber(active.follows, language)
                        : null,
                    },
                    {
                      key: "region",
                      label: t("servers.discover.region"),
                      value: active.region
                        ? t(`servers.discover.regions.${active.region}`, {
                            defaultValue: active.region,
                          })
                        : null,
                    },
                    {
                      key: "languages",
                      label: t("servers.discover.languages"),
                      value: active.languages.length
                        ? active.languages
                            .slice(0, 3)
                            .map((code) => languageName(code, language))
                            .join(", ")
                        : null,
                    },
                  ]
                    .filter((row) => !!row.value)
                    .map((row) => (
                      <div
                        key={row.key}
                        className="flex items-center gap-2 px-2.5 py-1.5"
                      >
                        <dt className="shrink-0 text-xs text-muted-foreground">
                          {row.label}
                        </dt>
                        <Hint
                          content={row.value ?? undefined}
                          variant="text"
                          truncatedOnly
                        >
                          <dd className="ml-auto min-w-0 truncate font-mono text-xs tabular-nums text-foreground">
                            {row.value}
                          </dd>
                        </Hint>
                      </div>
                    ))}
                </dl>
              </div>

              <div className="grid shrink-0 gap-2 border-t border-border p-2.5">
                {renderActions(active, activeFit)}
              </div>
            </>
          )}
        </section>
      </div>
    </div>
  );
}

function formatCount(value: number, language: string): string {
  return formatNumber(value, language);
}

function ServerArt({
  server,
  size,
  raised,
}: {
  server: ModrinthServer;
  size: string;
  raised: string;
}) {
  return (
    <span
      className={cn(
        "flex shrink-0 items-center justify-center overflow-hidden rounded-lg border border-border",
        raised,
        size,
      )}
    >
      {server.iconUrl ? (
        <img
          src={server.iconUrl}
          alt=""
          draggable={false}
          loading="lazy"
          className="size-full object-cover"
        />
      ) : (
        <Globe className="size-4 text-faint" />
      )}
    </span>
  );
}

function ServerContentCard({
  server,
  raised,
}: {
  server: ModrinthServer;
  raised: string;
}) {
  const { t } = useTranslation();
  const { content } = server;
  const versions = summarizeVersions(content.gameVersions);

  return (
    <div
      className={cn(
        "mx-2.5 mb-2.5 flex items-center gap-2 rounded-lg border border-border p-2",
        raised,
      )}
    >
      <span className="flex size-8 shrink-0 items-center justify-center overflow-hidden rounded-md bg-background/40">
        {content.kind === "modpack" && content.iconUrl ? (
          <img
            src={content.iconUrl}
            alt=""
            draggable={false}
            className="size-full object-cover"
          />
        ) : content.kind === "modpack" ? (
          <Package className="size-4 text-faint" />
        ) : (
          <ServerIcon className="size-4 text-faint" />
        )}
      </span>

      <span className="flex min-w-0 flex-1 flex-col">
        <Hint
          content={
            content.kind === "modpack"
              ? content.title || t("servers.discover.packOf")
              : t("servers.discover.vanilla")
          }
          variant="text"
          truncatedOnly
        >
          <span className="truncate text-xs font-medium text-foreground">
            {content.kind === "modpack"
              ? content.title || t("servers.discover.packOf")
              : t("servers.discover.vanilla")}
          </span>
        </Hint>
        <span className="flex min-w-0 items-center gap-1.5 text-2xs text-faint">
          {content.kind === "modpack" && content.loaders[0] && (
            <LoaderLabel loader={content.loaders[0]} />
          )}
          {versions && (
            <Hint content={versions} variant="text" truncatedOnly>
              <span className="min-w-0 truncate font-mono tabular-nums">
                {versions}
              </span>
            </Hint>
          )}
        </span>
      </span>
    </div>
  );
}
