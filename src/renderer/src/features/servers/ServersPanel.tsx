import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useAtomValue } from "jotai";
import {
  Check,
  ChevronDown,
  Download,
  HardDriveDownload,
  Loader2,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  Search,
  Server as ServerIcon,
  TriangleAlert,
  Zap,
} from "@/components/icons";
import { toast } from "@renderer/utilities/toast";
import { IServer } from "@/types/ServersList";
import { Button } from "@/components/ui/button";
import { Hint } from "@renderer/components/Hint";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuTrigger,
} from "@/components/ui/context-menu";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { SortMenu } from "@renderer/components/SortMenu";
import { RemovalItem, RemovalList } from "@renderer/components/RemovalCollapse";
import { showUndoToast } from "@renderer/utilities/undoToast";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { cn } from "@/lib/utils";
import { landingIndex, startDrag } from "@renderer/utilities/drag";
import { useDragAutoScroll } from "@renderer/utilities/useDragAutoScroll";
import { useDragEnd } from "@renderer/utilities/useDragEnd";
import { useDropSpot } from "@renderer/utilities/useDropSpot";
import {
  internetAtom,
  isDownloadedVersionAtom,
  selectedVersionAtom,
} from "@renderer/stores/atoms";
import type { ModrinthServer } from "@/types/ModrinthServers";
import { openNewInstance } from "@renderer/features/instances/newInstance";
import type { RunGameParams } from "@renderer/features/launch/types";
import { PingBars, ServerFavicon, formatPlayers } from "./ServerVisuals";
import { ServerDetails, ServerMenuItems } from "./ServerDetails";
import { ServerEditor } from "./ServerEditor";
import { ServerImport } from "./ServerImport";
import { checkServerCompatibility } from "./compat";
import { describePingError, runWithConcurrency } from "./ping";
import {
  ServerSort,
  countOnline,
  filterServers,
  findDuplicateAddress,
  reorder,
  sortServers,
} from "./serverList";
import { DiscoverSwitch } from "./discover/DiscoverSwitch";
import { ServerDiscovery } from "./discover/ServerDiscovery";
import {
  type ServerFit,
  fitInstanceOf,
  serverEntryOf,
  summarizeVersions,
} from "./discover/serverFit";
import { ServerPingState, toPingState } from "./types";
import { copyWithFeedback } from "@renderer/utilities/copyFeedback";
import { createDesktopShortcut } from "@renderer/features/instances/instanceActions";
import { useRedact } from "@renderer/features/streamer/streamerMode";
import { ContentProviderIcon } from "@renderer/components/ContentProviderIcon";
import { countFeature } from "@renderer/features/usage/usage";
import {
  FriendHeads,
  ServerFriendsSection,
  useFriendsByServer,
} from "@renderer/features/friends/ServerFriends";
import { friendsOn } from "@renderer/features/friends/friendsOnServers";
import { SearchField } from "@renderer/components/SearchField";

const api = window.api;

const SORTS: ServerSort[] = ["manual", "name", "players", "ping"];

type ServersView = "mine" | "discover";

export function ServersPanel({
  servers,
  setServers,
  quickConnectIp,
  setQuickConnectIp,
  runGame,
  onPlayed,
}: {
  servers: IServer[];
  setServers: React.Dispatch<React.SetStateAction<IServer[]>>;
  quickConnectIp: string | undefined;
  setQuickConnectIp: (ip: string) => void;
  runGame?: (params: RunGameParams) => Promise<void>;
  onPlayed: () => void;
}) {
  const { t } = useTranslation();
  const redact = useRedact();
  const isDownloadedVersion = useAtomValue(isDownloadedVersionAtom);
  const selectedVersion = useAtomValue(selectedVersionAtom);
  const isInternetOnline = useAtomValue(internetAtom);
  const friendsByServer = useFriendsByServer();

  const [statuses, setStatuses] = useState<Record<string, ServerPingState>>({});
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<ServerSort>("manual");
  const [selected, setSelected] = useState(0);
  const [mode, setMode] = useState<"details" | "create" | "edit">("details");
  const [drag, setDrag] = useState<{ index: number } | null>(null);
  const [isImporting, setIsImporting] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [view, setView] = useState<ServersView>("mine");

  const runsRef = useRef(0);
  const mountedRef = useRef(true);
  const inFlightRef = useRef(new Set<string>());
  const statusesRef = useRef(statuses);
  statusesRef.current = statuses;
  const listRef = useRef<HTMLDivElement | null>(null);

  const readOnly = isDownloadedVersion;
  const canQuickConnect = selectedVersion?.isQuickPlayMultiplayer === true;
  const instanceVersion = selectedVersion?.version.version.id;
  const fitInstance = useMemo(
    () =>
      selectedVersion ? fitInstanceOf(selectedVersion.version) : undefined,
    [selectedVersion],
  );

  const addresses = useMemo(
    () => servers.map((server) => server.ip).filter(Boolean),
    [servers],
  );
  const serverKeys = useMemo(() => {
    const seen = new Map<string, number>();
    return servers.map((server) => {
      const base = server.ip || server.name || "server";
      const occurrence = seen.get(base) ?? 0;
      seen.set(base, occurrence + 1);
      return occurrence ? `${base}#${occurrence}` : base;
    });
  }, [servers]);
  const serverKeySet = useMemo(() => new Set(serverKeys), [serverKeys]);
  const addressKey = addresses.join("|");

  const ping = useCallback(async (addresses: string[]) => {
    const targets = addresses.filter(
      (address) => !inFlightRef.current.has(address),
    );
    if (!targets.length) return;

    for (const address of targets) inFlightRef.current.add(address);

    setStatuses((prev) => {
      const next = { ...prev };
      for (const address of targets) {
        next[address] = { ...next[address], state: "pending" };
      }
      return next;
    });

    runsRef.current += 1;
    setIsRefreshing(true);

    await runWithConcurrency(
      targets,
      5,
      (address) => api.servers.ping(address),
      (address, result) => {
        inFlightRef.current.delete(address);
        if (!mountedRef.current) return;
        setStatuses((prev) => ({ ...prev, [address]: toPingState(result) }));
      },
    );

    for (const address of targets) inFlightRef.current.delete(address);

    runsRef.current -= 1;
    if (mountedRef.current && runsRef.current <= 0) setIsRefreshing(false);
  }, []);

  useEffect(() => {
    const targets = (addressKey ? addressKey.split("|") : []).filter(
      (address) =>
        !inFlightRef.current.has(address) && !statusesRef.current[address],
    );

    void ping(targets);
  }, [addressKey, ping]);

  useEffect(() => {
    mountedRef.current = true;

    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (selected >= servers.length)
      setSelected(Math.max(0, servers.length - 1));
  }, [servers.length, selected]);

  const visible = useMemo(() => {
    const filtered = filterServers(servers, query);
    return sortServers(filtered, sort, statuses);
  }, [servers, query, sort, statuses]);

  const onlineCount = countOnline(servers, statuses);
  const current = servers[selected];
  const canReorder = !readOnly && sort === "manual" && !query.trim();

  const play = useCallback(
    (server: IServer) => {
      if (!runGame || !selectedVersion) return;

      countFeature("launch.server");
      void runGame({
        version: selectedVersion,
        quick: { multiplayer: server.ip },
      });
      onPlayed();
    },
    [runGame, selectedVersion, onPlayed],
  );

  const createShortcut = useCallback(
    (server: IServer) => {
      if (!selectedVersion) return;
      void createDesktopShortcut(selectedVersion, t, {
        server: server.ip,
        label: server.name || server.ip,
      });
    },
    [selectedVersion, t],
  );

  const addDiscovered = useCallback(
    (server: ModrinthServer) => {
      countFeature("servers.discoverAdd");
      setServers((prev) =>
        findDuplicateAddress(prev, server.address) >= 0
          ? prev
          : [...prev, serverEntryOf(server)],
      );
      toast.success(t("servers.added"));
    },
    [setServers, t],
  );

  const copyAddress = useCallback(async (server: IServer) => {
    await copyWithFeedback(server.ip);
  }, []);

  const removeServer = useCallback(
    (index: number) => {
      const removed = servers[index];
      if (!removed) return;

      const wasQuickConnect =
        quickConnectIp === removed.ip &&
        !servers.some((entry, i) => i !== index && entry.ip === removed.ip);

      setServers((prev) => prev.filter((_, i) => i !== index));
      setSelected((current) => (index < current ? current - 1 : current));
      setMode("details");
      if (wasQuickConnect) setQuickConnectIp("");

      showUndoToast(t("servers.deleted"), () => {
        setServers((prev) => {
          if (prev.includes(removed)) return prev;
          const next = [...prev];
          next.splice(Math.min(index, next.length), 0, removed);
          return next;
        });
        if (wasQuickConnect) setQuickConnectIp(removed.ip);
      });
    },
    [quickConnectIp, servers, setQuickConnectIp, setServers, t],
  );

  const move = useCallback(
    (from: number, to: number) => {
      if (!canReorder) return;
      if (to < 0 || to >= servers.length) return;

      setServers((prev) => reorder(prev, from, to));
      setSelected(to);
    },
    [canReorder, servers.length, setServers],
  );

  useDragEnd(drag !== null, () => setDrag(null));
  useDragAutoScroll(drag !== null, () =>
    listRef.current?.closest<HTMLElement>('[data-slot="scroll-area-viewport"]'),
  );
  const { spot: dropSpot, zone: dropZone } = useDropSpot({
    drag,
    axis: "y",
    accept: ({ item, edge }) =>
      drag &&
      item !== undefined &&
      edge &&
      landingIndex(drag.index, Number(item), edge) !== drag.index
        ? { item, edge }
        : null,
    onDrop: ({ item, edge }) => {
      setDrag(null);
      if (drag && edge) {
        move(drag.index, landingIndex(drag.index, Number(item), edge));
      }
    },
  });

  const handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const step = event.key === "ArrowDown" ? 1 : -1;

      if (event.altKey) {
        if (event.shiftKey) move(selected, step > 0 ? servers.length - 1 : 0);
        else move(selected, selected + step);
        return;
      }

      const order = visible.map((server) => servers.indexOf(server));
      const position = order.indexOf(selected);
      const next =
        order[Math.min(order.length - 1, Math.max(0, position + step))];
      if (next !== undefined) setSelected(next);
      return;
    }

    if (event.key === "Enter" && current) {
      event.preventDefault();
      play(current);
      return;
    }

    if (event.key === "Delete" && current && !readOnly) {
      event.preventDefault();
      removeServer(selected);
    }
  };

  const viewSwitch = (
    <DiscoverSwitch
      value={view}
      onChange={setView}
      items={[
        {
          id: "mine",
          label: t("servers.discover.mine"),
          icon: <ServerIcon className="size-4" />,
          count: servers.length,
        },
        {
          id: "discover",
          label: "Modrinth",
          icon: <ContentProviderIcon provider="modrinth" className="size-4" />,
        },
      ]}
    />
  );

  if (view === "discover") {
    return (
      <div className="flex h-full min-h-0 flex-col">
        <ServerDiscovery
          leading={viewSwitch}
          instance={fitInstance}
          offlineReason={
            isInternetOnline ? null : t("newInstance.blockers.internet")
          }
          renderActions={(server, fit) => (
            <DiscoverActions
              server={server}
              fit={fit}
              instanceVersion={instanceVersion}
              inList={findDuplicateAddress(servers, server.address) >= 0}
              readOnly={readOnly}
              canPlay={!!runGame && !!selectedVersion}
              onPlay={() => {
                if (!runGame || !selectedVersion) return;
                countFeature("launch.server");
                void runGame({
                  version: selectedVersion,
                  quick: { multiplayer: server.address },
                });
                onPlayed();
              }}
              onAdd={() => addDiscovered(server)}
              onCreate={() =>
                openNewInstance({ source: "server", modrinthServer: server })
              }
            />
          )}
        />
      </div>
    );
  }

  const addButton = (
    <div className="flex shrink-0 items-center">
      <Button
        variant="outline"
        className="rounded-r-none border-r-0 text-body"
        onClick={() => setMode("create")}
      >
        <Plus />
        {t("common.add")}
      </Button>
      <DropdownMenu>
        <Hint content={t("servers.addWays")}>
          <DropdownMenuTrigger asChild>
            <Button
              variant="outline"
              size="icon"
              className="w-8 rounded-l-none"
              aria-label={t("servers.addWays")}
            >
              <ChevronDown />
            </Button>
          </DropdownMenuTrigger>
        </Hint>
        <DropdownMenuContent align="end" className="min-w-52">
          <DropdownMenuItem onSelect={() => setMode("create")}>
            <Pencil />
            <span>{t("servers.discover.byAddress")}</span>
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => setIsImporting(true)}>
            <Download />
            <span>{t("servers.import")}</span>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );

  const toolbar = (
    <div className="flex h-9 min-w-0 shrink-0 items-center gap-2">
      {viewSwitch}

      <SearchField
        className="w-full max-w-90 min-w-36 flex-1"
        inputClassName="h-9 text-body"
        value={query}
        placeholder={t("common.search")}
        aria-label={t("common.search")}
        onValueChange={setQuery}
      />

      <SortMenu
        labelled
        value={sort}
        options={SORTS.map((value) => ({
          value,
          label: t(`servers.sort.${value}`),
        }))}
        onChange={setSort}
      />

      <span className="ml-auto" />

      {servers.length > 0 && (
        <span className="shrink-0 text-body whitespace-nowrap text-muted-foreground tabular-nums">
          {t("servers.onlineOf", {
            online: onlineCount,
            total: servers.length,
          })}
        </span>
      )}

      <Hint content={t("common.refresh")}>
        <Button
          variant="outline"
          size="icon"
          aria-label={t("common.refresh")}
          disabled={isRefreshing || !addresses.length}
          onClick={() => void ping(addresses)}
        >
          <RefreshCw className={cn(isRefreshing && "animate-spin")} />
        </Button>
      </Hint>

      {!readOnly && addButton}
    </div>
  );

  const showDetails = servers.length > 0 || mode !== "details";

  return (
    <>
      <div className="flex h-full min-h-0 flex-col gap-3">
        {toolbar}

        <div
          className={cn(
            "grid min-h-0 flex-1 gap-4",
            showDetails ? "grid-cols-[minmax(0,1fr)_21rem]" : "grid-cols-1",
          )}
        >
          {!servers.length ? (
            <Empty className="h-full rounded-xl bg-surface-2">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <ServerIcon />
                </EmptyMedia>
                <EmptyTitle>{t("servers.noServers")}</EmptyTitle>
                <EmptyDescription>
                  {t("servers.noServersHint")}
                </EmptyDescription>
              </EmptyHeader>
              {!readOnly && <EmptyContent>{addButton}</EmptyContent>}
            </Empty>
          ) : !visible.length ? (
            <Empty className="h-full rounded-xl bg-surface-2">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <Search />
                </EmptyMedia>
                <EmptyTitle>{t("common.notFound")}</EmptyTitle>
              </EmptyHeader>
              <EmptyContent>
                <Button variant="outline" onClick={() => setQuery("")}>
                  {t("common.clearSearch")}
                </Button>
              </EmptyContent>
            </Empty>
          ) : (
            <ScrollArea className="surface-lit h-full min-h-0 rounded-xl bg-surface-2">
              <div
                ref={listRef}
                role="listbox"
                tabIndex={0}
                aria-label={t("servers.title")}
                onKeyDown={handleKeyDown}
                className="flex flex-col gap-0.5 rounded-xl p-1.5 outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
                {...dropZone}
              >
                <RemovalList sourceKeys={serverKeySet}>
                  {visible.map((server) => {
                    const index = servers.indexOf(server);
                    const itemKey = serverKeys[index];
                    const status = statuses[server.ip];
                    const isOnline = status?.state === "online";
                    const offlineLabel =
                      status?.state === "offline"
                        ? describePingError(status.result?.error) === "dns"
                          ? t("servers.statusNotFound")
                          : t("servers.statusOffline")
                        : "";
                    const mismatch =
                      checkServerCompatibility(
                        status?.result?.versionName,
                        instanceVersion,
                      ) === "mismatch";
                    const players = status?.result?.players;

                    return (
                      <RemovalItem key={itemKey} itemKey={itemKey}>
                        <ContextMenu>
                          <ContextMenuTrigger asChild>
                            <div
                              role="option"
                              aria-selected={index === selected}
                              draggable={canReorder}
                              data-drop-item={index}
                              data-drop-edge={
                                dropSpot?.item === String(index)
                                  ? dropSpot.edge
                                  : undefined
                              }
                              data-dragged={drag?.index === index || undefined}
                              onDragStart={(event) => {
                                startDrag(event, redact.text(server.name));
                                setDrag({ index });
                              }}
                              onClick={() => {
                                setSelected(index);
                                setMode("details");
                              }}
                              onDoubleClick={() => play(server)}
                              className={cn(
                                "flex h-13 min-w-0 cursor-default items-center gap-3 rounded-lg pr-3 pl-2 transition-colors",
                                index === selected
                                  ? "bg-row-selected"
                                  : "hover:bg-row-hover",
                              )}
                            >
                              <ServerFavicon
                                icon={status?.result?.favicon ?? server.icon}
                                size={36}
                              />

                              <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                                <div className="flex min-w-0 items-center gap-1.5">
                                  <Hint
                                    content={redact.text(server.name)}
                                    variant="text"
                                    truncatedOnly
                                  >
                                    <span className="min-w-0 truncate text-sm font-semibold text-foreground">
                                      {redact.text(server.name)}
                                    </span>
                                  </Hint>
                                  {quickConnectIp === server.ip && (
                                    <Hint content={t("servers.quickConnect")}>
                                      <Zap
                                        className="size-3.5 shrink-0 text-warning"
                                        aria-label={t("servers.quickConnect")}
                                      />
                                    </Hint>
                                  )}
                                  {mismatch && (
                                    <Hint
                                      content={t("servers.incompatibleShort")}
                                    >
                                      <TriangleAlert
                                        className="size-3.5 shrink-0 text-warning"
                                        aria-label={t(
                                          "servers.incompatibleShort",
                                        )}
                                      />
                                    </Hint>
                                  )}
                                </div>
                                <Hint
                                  content={redact.value(server.ip)}
                                  variant="text"
                                  truncatedOnly
                                >
                                  <span className="min-w-0 truncate text-xs text-muted-foreground">
                                    {redact.value(server.ip)}
                                  </span>
                                </Hint>
                              </div>

                              <FriendHeads
                                friends={friendsOn(friendsByServer, server.ip)}
                              />

                              <div className="flex shrink-0 flex-col items-end gap-0.5 whitespace-nowrap tabular-nums">
                                {players ? (
                                  <span className="text-body text-foreground">
                                    {formatPlayers(players)}
                                  </span>
                                ) : (
                                  offlineLabel && (
                                    <span className="text-xs text-muted-foreground">
                                      {offlineLabel}
                                    </span>
                                  )
                                )}
                                {isOnline && status.latencyMs !== undefined && (
                                  <span className="text-xs text-faint">
                                    {status.latencyMs} {t("servers.ms")}
                                  </span>
                                )}
                              </div>

                              {status?.state === "pending" ? (
                                <Loader2 className="size-3.5 shrink-0 animate-spin text-faint" />
                              ) : (
                                <PingBars
                                  latencyMs={status?.latencyMs}
                                  offline={!isOnline}
                                  className="shrink-0"
                                />
                              )}
                            </div>
                          </ContextMenuTrigger>

                          <ContextMenuContent className="min-w-52">
                            <ServerMenuItems
                              menu="context"
                              canPlay={!!runGame && !!selectedVersion}
                              canShortcut={!!selectedVersion}
                              readOnly={readOnly}
                              onPlay={() => play(server)}
                              onCopy={() => void copyAddress(server)}
                              onShortcut={() => createShortcut(server)}
                              onEdit={() => {
                                setSelected(index);
                                setMode("edit");
                              }}
                              onDelete={() => removeServer(index)}
                            />
                          </ContextMenuContent>
                        </ContextMenu>
                      </RemovalItem>
                    );
                  })}
                </RemovalList>
              </div>
            </ScrollArea>
          )}

          {showDetails && (
            <aside className="surface-lit flex min-h-0 flex-col overflow-hidden rounded-xl bg-surface-2">
              {mode !== "details" ? (
                <ServerEditor
                  key={mode === "edit" ? `edit:${selected}` : "create"}
                  servers={servers}
                  editIndex={mode === "edit" ? selected : null}
                  onCancel={() => setMode("details")}
                  onSubmit={(server) => {
                    if (mode !== "edit") countFeature("servers.add");
                    if (mode === "edit") {
                      if (current && quickConnectIp === current.ip) {
                        setQuickConnectIp(server.ip);
                      }
                      setServers((prev) =>
                        prev.map((entry, index) =>
                          index === selected ? server : entry,
                        ),
                      );
                    } else {
                      setServers((prev) => [...prev, server]);
                      setSelected(servers.length);
                      toast.success(t("servers.added"));
                    }

                    setMode("details");
                  }}
                />
              ) : current ? (
                <ServerDetails
                  server={current}
                  status={statuses[current.ip]}
                  instanceVersion={instanceVersion}
                  readOnly={readOnly}
                  canPlay={!!runGame && !!selectedVersion}
                  canShortcut={!!selectedVersion}
                  canQuickConnect={canQuickConnect}
                  isQuickConnect={quickConnectIp === current.ip}
                  onPlay={() => play(current)}
                  onEdit={() => setMode("edit")}
                  onDelete={() => removeServer(selected)}
                  onCopy={() => void copyAddress(current)}
                  onShortcut={() => createShortcut(current)}
                  onRecheck={() => void ping([current.ip])}
                  onChangeTextures={(value) =>
                    setServers((prev) =>
                      prev.map((entry, index) =>
                        index === selected
                          ? { ...entry, acceptTextures: value }
                          : entry,
                      ),
                    )
                  }
                  onToggleQuickConnect={() =>
                    setQuickConnectIp(
                      quickConnectIp === current.ip ? "" : current.ip,
                    )
                  }
                  friends={
                    <ServerFriendsSection
                      groups={friendsByServer}
                      address={current.ip}
                      raised="bg-surface-3"
                    />
                  }
                />
              ) : (
                <Empty className="h-full">
                  <EmptyHeader>
                    <EmptyTitle>{t("servers.selectHint")}</EmptyTitle>
                  </EmptyHeader>
                </Empty>
              )}
            </aside>
          )}
        </div>
      </div>

      {isImporting && (
        <ServerImport
          servers={servers}
          onClose={() => setIsImporting(false)}
          onImport={(imported) => {
            countFeature("servers.import");
            setServers((prev) => [...prev, ...imported]);
            setIsImporting(false);
            toast.success(
              t("servers.imported", {
                count: imported.length,
                total: imported.length,
              }),
            );
          }}
        />
      )}
    </>
  );
}

function DiscoverActions({
  server,
  fit,
  instanceVersion,
  inList,
  readOnly,
  canPlay,
  onPlay,
  onAdd,
  onCreate,
}: {
  server: ModrinthServer;
  fit: ServerFit | null;
  instanceVersion: string | undefined;
  inList: boolean;
  readOnly: boolean;
  canPlay: boolean;
  onPlay: () => void;
  onAdd: () => void;
  onCreate: () => void;
}) {
  const { t } = useTranslation();
  const { content } = server;

  const note =
    fit === "packVersion"
      ? t("servers.discover.fit.packVersion")
      : fit === "otherVersion"
        ? t("servers.discover.fit.otherVersion", {
            version: instanceVersion,
            versions: summarizeVersions(content.gameVersions),
          })
        : fit === "needsPack"
          ? t("servers.discover.fit.needsPack", {
              title:
                (content.kind === "modpack" ? content.title : null) ??
                server.name,
            })
          : null;

  const canJoin = fit === "ready" || fit === "packVersion";

  return (
    <>
      {note && (
        <p className="flex items-start gap-1.5 text-xs text-warning">
          <TriangleAlert className="mt-px size-3.5 shrink-0" />
          <span className="min-w-0">{note}</span>
        </p>
      )}

      <div className="flex items-center gap-2">
        {canJoin ? (
          <Button
            variant="outline"
            className="min-w-0 flex-1"
            disabled={!canPlay}
            onClick={onPlay}
          >
            <Play />
            <Hint content={t("servers.join")} variant="text" truncatedOnly>
              <span className="truncate">{t("servers.join")}</span>
            </Hint>
          </Button>
        ) : (
          <Button
            variant="outline"
            className="min-w-0 flex-1"
            onClick={onCreate}
          >
            <HardDriveDownload />
            <Hint
              content={t("servers.discover.createInstance")}
              variant="text"
              truncatedOnly
            >
              <span className="truncate">
                {t("servers.discover.createInstance")}
              </span>
            </Hint>
          </Button>
        )}

        {!readOnly && fit !== "needsPack" && (
          <Button
            variant="outline"
            className="shrink-0"
            disabled={inList}
            onClick={onAdd}
          >
            {inList ? <Check /> : <Plus />}
            {inList ? t("servers.discover.inList") : t("servers.discover.add")}
          </Button>
        )}
      </div>
    </>
  );
}
