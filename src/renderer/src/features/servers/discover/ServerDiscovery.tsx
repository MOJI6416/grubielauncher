import {
  type CSSProperties,
  type ReactNode,
  useEffect,
  useMemo,
  useState,
  useRef,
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
import { KeyValue } from "@renderer/components/layout/KeyValue";
import { Button } from "@/components/ui/button";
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
import { formatCompactNumber } from "@renderer/utilities/numbers";
import { ignoreFailure } from "@renderer/utilities/ignoreFailure";
import { SortMenu } from "@renderer/components/SortMenu";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { PingBars, StatusDot, formatPlayers } from "../ServerVisuals";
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
import {
  ClearSearchButton,
  clearsOnEscape,
} from "@renderer/components/SearchField";

const api = window.api;

const ROW_HEIGHT = 56;
const CATEGORY_LIMIT = 8;

export type DiscoveryType = "compatible" | "all" | "vanilla" | "modpack";

export function ServerDiscovery({
  leading,
  instance,
  initialServer,
  isBusy = false,
  offlineReason = null,
  renderActions,
}: {
  leading?: ReactNode;
  instance?: ServerFitInstance;
  initialServer?: ModrinthServer;
  isBusy?: boolean;
  offlineReason?: string | null;
  renderActions: (server: ModrinthServer, fit: ServerFit | null) => ReactNode;
}) {
  const { t } = useTranslation();
  const settings = useAtomValue(settingsAtom);
  const language = settings.lang || "en";
  const friendsByServer = useFriendsByServer();

  const [rawQuery, setRawQuery] = useState(initialServer?.name ?? "");
  const searchRef = useRef<HTMLInputElement>(null);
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
  const hasActiveGallery = activeServerId ? activeServerId in galleries : false;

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

  const types: DiscoveryType[] = instance
    ? ["compatible", "all", "vanilla", "modpack"]
    : ["all", "vanilla", "modpack"];

  const facts = active
    ? [
        {
          id: "online",
          label: t("servers.discover.online"),
          value: active.ping
            ? formatPlayers({
                online: active.ping.playersOnline,
                max: active.ping.playersMax,
              })
            : null,
        },
        {
          id: "plays",
          label: t("servers.discover.plays"),
          value: active.verifiedPlays
            ? formatCompactNumber(active.verifiedPlays, language)
            : null,
        },
        {
          id: "follows",
          label: t("servers.discover.follows"),
          value: active.follows
            ? formatCompactNumber(active.follows, language)
            : null,
        },
        {
          id: "region",
          label: t("servers.discover.region"),
          value: active.region
            ? t(`servers.discover.regions.${active.region}`, {
                defaultValue: active.region,
              })
            : null,
        },
        {
          id: "languages",
          label: t("servers.discover.languages"),
          value: active.languages.length
            ? active.languages
                .slice(0, 3)
                .map((code) => languageName(code, language))
                .join(", ")
            : null,
        },
      ].flatMap((fact) => (fact.value ? [{ ...fact, value: fact.value }] : []))
    : [];

  const activePing =
    activeStatus?.state === "online" && activeStatus.latencyMs !== undefined
      ? `${activeStatus.latencyMs} ${t("servers.ms")}`
      : activeStatus?.state === "offline"
        ? t("servers.discover.pingOffline")
        : null;

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <div className="flex h-9 min-w-0 shrink-0 items-center gap-2">
        {leading}

        <label
          className={cn(
            "flex h-9 w-full min-w-28 flex-1 items-center gap-2 rounded-lg bg-surface-2 pl-3 focus-within:ring-2 focus-within:ring-ring",
            rawQuery && !isBusy ? "pr-1" : "pr-3",
          )}
        >
          {discovery.isLoading ? (
            <Loader2 className="size-4 shrink-0 animate-spin text-faint" />
          ) : (
            <Search className="size-4 shrink-0 text-faint" />
          )}
          <input
            ref={searchRef}
            value={rawQuery}
            disabled={isBusy}
            placeholder={t("servers.discover.search")}
            aria-label={t("servers.discover.search")}
            className="h-full min-w-0 flex-1 bg-transparent text-body text-foreground outline-none placeholder:text-faint disabled:opacity-50"
            onChange={(event) => setRawQuery(event.target.value)}
            onKeyDown={(event) =>
              clearsOnEscape(event, rawQuery, () => setRawQuery(""))
            }
          />
          {rawQuery && !isBusy && (
            <ClearSearchButton
              onClear={() => {
                setRawQuery("");
                searchRef.current?.focus();
              }}
            />
          )}
        </label>

        <Select
          value={type}
          disabled={isBusy}
          onValueChange={(value) => setType(value as DiscoveryType)}
        >
          <SelectTrigger
            className="w-fit min-w-32 shrink-0"
            aria-label={t("servers.discover.typeLabel")}
          >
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

        <div className="min-w-32 shrink-0">
          <VirtualizedSelect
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

        <div className="min-w-36 shrink-0">
          <VirtualizedSelect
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
          className="size-9"
          options={MODRINTH_SERVER_SORTS.map((value) => ({
            value,
            label: t(`servers.discover.sort.${value}`),
          }))}
          onChange={setSort}
        />
      </div>

      <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)_21rem] gap-4">
        <section className="flex min-h-0 flex-col">
          <div
            ref={setScrollElement}
            className="min-h-0 flex-1 overflow-y-auto rounded-xl"
          >
            {items.length === 0 && discovery.isLoading && !offlineReason ? (
              <ListSkeleton
                rows={8}
                rowClassName="h-14"
                iconClassName="size-9 rounded-lg"
              />
            ) : items.length === 0 ? (
              <Empty className="h-full rounded-xl bg-surface-2">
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
                  <EmptyContent>
                    <Button variant="outline" onClick={discovery.reload}>
                      <RotateCw />
                      {t("common.retry")}
                    </Button>
                  </EmptyContent>
                ) : (
                  isCompatible && (
                    <EmptyContent>
                      <Button variant="outline" onClick={() => setType("all")}>
                        {t("servers.discover.type.all")}
                      </Button>
                    </EmptyContent>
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
                  const playersOnline = formatCompactNumber(
                    server.ping?.playersOnline ?? 0,
                    language,
                  );

                  return (
                    <button
                      key={server.id}
                      type="button"
                      role="option"
                      aria-selected={activeId === server.id}
                      data-wave-row
                      style={
                        {
                          transform: `translateY(${row.start}px)`,
                          "--wave-index": row.index,
                        } as CSSProperties
                      }
                      onClick={() => setActiveId(server.id)}
                      className="absolute top-0 left-0 flex h-13 w-full items-center gap-3 rounded-xl bg-surface-2 pr-3 pl-2.5 text-left transition-colors hover:bg-surface-3 aria-selected:bg-row-selected"
                    >
                      <ServerArt server={server} size="size-9" />

                      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                        <span className="flex min-w-0 items-center gap-1.5">
                          <Hint
                            content={server.name}
                            variant="text"
                            truncatedOnly
                          >
                            <span className="min-w-0 truncate text-sm font-semibold text-foreground">
                              {server.name}
                            </span>
                          </Hint>
                          {server.content.kind === "modpack" && (
                            <span className="shrink-0 rounded-md bg-surface-3 px-1.5 text-xs leading-5 text-muted-foreground">
                              {t("servers.discover.modpack")}
                            </span>
                          )}
                          {fit && fit !== "ready" && (
                            <Hint
                              content={t(`servers.discover.fitShort.${fit}`)}
                            >
                              <TriangleAlert
                                className="size-3.5 shrink-0 text-warning"
                                aria-label={t(
                                  `servers.discover.fitShort.${fit}`,
                                )}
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
                        <span className="flex items-center gap-1 text-body whitespace-nowrap text-foreground tabular-nums">
                          <Users className="size-3.5 text-faint" />
                          {playersOnline}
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
            <div className="flex h-8 shrink-0 items-center justify-center gap-2 text-xs text-muted-foreground">
              <Loader2 className="size-3.5 animate-spin" />
              {t("common.searching")}
            </div>
          )}
        </section>

        <section className="surface-lit flex min-h-0 flex-col overflow-hidden rounded-xl bg-surface-2">
          {!active ? (
            <Empty className="h-full">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <ServerIcon />
                </EmptyMedia>
                <EmptyTitle>{t("servers.selectHint")}</EmptyTitle>
              </EmptyHeader>
            </Empty>
          ) : (
            <>
              {isGalleryOpen && galleryImages.length > 0 && (
                <RemoteGalleryViewer
                  images={galleryImages}
                  startIndex={0}
                  title={active.name}
                  onClose={() => setGalleryOpen(false)}
                />
              )}

              <header className="flex shrink-0 items-start gap-3 px-4 pt-3 pb-3">
                <ServerArt server={active} size="size-10" />

                <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <Hint content={active.name} variant="text" truncatedOnly>
                    <h2 className="truncate text-sm font-semibold text-foreground">
                      {active.name}
                    </h2>
                  </Hint>
                  <span className="flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
                    <StatusDot state={activeStatus?.state ?? "pending"} />
                    <Hint content={t("servers.copyAddress")}>
                      <button
                        type="button"
                        aria-label={t("servers.copyAddress")}
                        onClick={() => void copyWithFeedback(active.address)}
                        className="group flex min-w-0 items-center gap-1 text-left transition-colors hover:text-foreground"
                      >
                        <span className="min-w-0 truncate">
                          {active.address}
                        </span>
                        <Copy className="size-3 shrink-0 opacity-0 transition-opacity group-hover:opacity-100" />
                      </button>
                    </Hint>
                    {activePing && (
                      <span className="shrink-0 whitespace-nowrap text-faint tabular-nums">
                        {activePing}
                      </span>
                    )}
                  </span>
                </div>

                {galleryImages.length > 0 && (
                  <Hint content={t("common.gallery")}>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      className="shrink-0"
                      aria-label={t("common.gallery")}
                      onClick={() => setGalleryOpen(true)}
                    >
                      <Images />
                    </Button>
                  </Hint>
                )}
                <Hint content={t("servers.discover.openModrinth")}>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    className="-mr-2 shrink-0"
                    aria-label={t("servers.discover.openModrinth")}
                    onClick={() => void api.shell.openExternal(active.url)}
                  >
                    <ExternalLink />
                  </Button>
                </Hint>
              </header>

              <div className="flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto px-4 pb-3">
                {active.summary && (
                  <Hint content={active.summary} variant="text" truncatedOnly>
                    <p className="line-clamp-3 shrink-0 text-body leading-snug break-words text-muted-foreground">
                      {active.summary}
                    </p>
                  </Hint>
                )}

                <ServerContentLine server={active} />

                {active.categories.length > 0 && (
                  <div className="flex shrink-0 flex-wrap gap-1">
                    {active.categories
                      .slice(0, CATEGORY_LIMIT)
                      .map((category) => (
                        <span
                          key={category}
                          className="rounded-md bg-surface-3 px-1.5 py-0.5 text-xs text-muted-foreground"
                        >
                          {t(`servers.discover.categories.${category}`, {
                            defaultValue: category,
                          })}
                        </span>
                      ))}
                  </div>
                )}

                <ServerFriendsSection
                  groups={friendsByServer}
                  address={active.address}
                  raised="bg-surface-3"
                />

                {facts.length > 0 && (
                  <KeyValue items={facts} className="shrink-0 tabular-nums" />
                )}
              </div>

              <div className="grid shrink-0 gap-2 px-4 pb-3">
                {renderActions(active, activeFit)}
              </div>
            </>
          )}
        </section>
      </div>
    </div>
  );
}

function ServerArt({ server, size }: { server: ModrinthServer; size: string }) {
  return (
    <span
      className={cn(
        "flex shrink-0 items-center justify-center overflow-hidden rounded-lg bg-surface-3",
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

function ServerContentLine({ server }: { server: ModrinthServer }) {
  const { t } = useTranslation();
  const { content } = server;
  const versions = summarizeVersions(content.gameVersions);
  const title =
    content.kind === "modpack"
      ? content.title || t("servers.discover.packOf")
      : t("servers.discover.vanilla");

  return (
    <div className="flex h-6 min-w-0 shrink-0 items-center gap-2">
      <span className="flex size-6 shrink-0 items-center justify-center overflow-hidden rounded-md bg-surface-3 text-faint">
        {content.kind === "modpack" && content.iconUrl ? (
          <img
            src={content.iconUrl}
            alt=""
            draggable={false}
            className="size-full object-cover"
          />
        ) : content.kind === "modpack" ? (
          <Package className="size-3.5" />
        ) : (
          <ServerIcon className="size-3.5" />
        )}
      </span>
      <Hint content={title} variant="text" truncatedOnly>
        <span className="min-w-0 truncate text-body font-medium text-foreground">
          {title}
        </span>
      </Hint>
      {content.kind === "modpack" && content.loaders[0] && (
        <span className="shrink-0 text-xs text-muted-foreground">
          <LoaderLabel loader={content.loaders[0]} />
        </span>
      )}
      {versions && (
        <Hint content={versions} variant="text" truncatedOnly>
          <span className="min-w-0 shrink truncate text-xs text-muted-foreground tabular-nums">
            {versions}
          </span>
        </Hint>
      )}
    </div>
  );
}
