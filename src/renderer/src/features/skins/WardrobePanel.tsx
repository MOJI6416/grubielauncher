import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useAtomValue, useSetAtom } from "jotai";
import { toast } from "@renderer/utilities/toast";
import {
  ArrowRight,
  Brush,
  Check,
  ChevronDown,
  Download,
  Ellipsis,
  ExternalLink,
  Flag,
  Globe,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Shirt,
  Star,
  Trash2,
  ScanSearch,
  LayoutGrid,
  X,
} from "@/components/icons";
import { ICape, ISkinEntry, SkinsData } from "@/types/SkinManager";
import type { IAuth, ILocalAccount } from "@/types/Account";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuTrigger,
} from "@/components/ui/context-menu";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@/components/ui/empty";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { cn } from "@/lib/utils";
import { Confirmation } from "@renderer/components/Modals/Confirmation";
import { Hint } from "@renderer/components/Hint";
import { RemovalItem, RemovalList } from "@renderer/components/RemovalCollapse";
import { SegmentedControl } from "@renderer/components/SegmentedControl";
import { SortMenu } from "@renderer/components/SortMenu";
import { KeyValue } from "@renderer/components/layout/KeyValue";
import { Collapse } from "@/components/ui/collapse";
import { pathsAtom, rpcSkinVersionAtom } from "@renderer/stores/atoms";
import { resolveLocalImage } from "@renderer/utilities/localMedia";
import { showFailureToast } from "@renderer/utilities/failures";
import type { FailureInfo } from "@/shared/errors";
import type { TFunction } from "i18next";
import { AddSkinDialog, AddSkinRequest } from "./AddSkinDialog";
import { PublishSkinDialog, PublishType } from "./PublishSkinDialog";
import { SkinHead } from "./SkinHead";
import { LiveSkin } from "./LiveSkin";
import { PhotoStudio, SkinPainter } from "./SkinDialogs";
import { SkinStage } from "./SkinStage";
import type { StudioStart } from "./studioStart";
import { useHoverIntent } from "./useHoverIntent";
import { detectModelFromUrl, fetchTextureBytes } from "./skinPixels";
import { useSkinTexture } from "./useSkinTexture";
import {
  buildSkinList,
  canDeleteSkin,
  capeLabel,
  countSkinFilters,
  exportFileName,
  findCape,
  isGeneratedSkinName,
  paintedName,
  pendingSkinChanges,
  pickSelectedSkinId,
  shortSkinLabel,
  SKIN_FILTERS,
  SKIN_SORTS,
  SkinFilter,
  SkinSort,
  toggleFavorite,
} from "./skinLibrary";
import { readFavorites, writeFavorites } from "./favorites";
import { copyWithFeedback } from "@renderer/utilities/copyFeedback";
import { LITTLESKIN_CLOSET_URL } from "@/shared/config";
import { accountAuthServer } from "@renderer/features/accounts/identity";
import { ignoreFailure } from "@renderer/utilities/ignoreFailure";
import { countFeature } from "@renderer/features/usage/usage";
import { SearchField } from "@renderer/components/SearchField";
import { GrubieMedia } from "@renderer/features/grubie/GrubieMedia";

const api = window.api;
const ELYBY_SKINS_URL = "https://ely.by/skins";

type Busy =
  | "apply"
  | "cape"
  | "import"
  | "reset"
  | "regenerate"
  | "publish"
  | "delete"
  | "export"
  | "model"
  | null;

const skinErrorDescription =
  (t: TFunction) =>
  (info: FailureInfo | null): string | undefined => {
    const code = info?.message ?? "";
    if (!/^[a-z0-9_]+$/.test(code)) return undefined;

    return t(`manageSkins.errors.${code}`, { defaultValue: "" }) || undefined;
  };

function SkinTile({
  skin,
  isSelected,
  isActive,
  isFavorite,
  capeUrl,
  canApply,
  canDelete,
  onSelect,
  onApply,
  onToggleFavorite,
  onDelete,
}: {
  skin: ISkinEntry;
  isSelected: boolean;
  isActive: boolean;
  isFavorite: boolean;
  capeUrl?: string;
  canApply: boolean;
  canDelete: boolean;
  onSelect: (id: string) => void;
  onApply: (id: string) => void;
  onToggleFavorite: (id: string) => void;
  onDelete: (id: string) => void;
}) {
  const { t } = useTranslation();
  const { isHovered, handlers } = useHoverIntent();
  const generated = isGeneratedSkinName(skin.name);

  return (
    <ContextMenu>
      <Hint content={skin.name} variant="text" truncatedOnly={!generated}>
        <ContextMenuTrigger asChild>
          <button
            type="button"
            role="option"
            aria-selected={isSelected}
            onClick={() => onSelect(skin.id)}
            onDoubleClick={() => onApply(skin.id)}
            {...handlers}
            className={cn(
              "relative flex flex-col items-center gap-1 rounded-lg p-2 transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
              isSelected ? "bg-row-selected" : "hover:bg-surface-3",
            )}
          >
            <LiveSkin
              active={isHovered}
              skinUrl={skin.url}
              capeUrl={capeUrl}
              model={skin.model}
              className="h-24 w-full"
            >
              {skin.character ? (
                <img
                  src={resolveLocalImage(skin.character)}
                  width={48}
                  height={96}
                  loading="lazy"
                  alt=""
                  className="h-24 w-12 object-contain [image-rendering:pixelated]"
                />
              ) : (
                <SkinHead url={skin.url} size={48} />
              )}
            </LiveSkin>

            <span
              className={cn(
                "w-full truncate text-center text-xs leading-4",
                generated ? "font-mono text-faint" : "text-muted-foreground",
              )}
            >
              {shortSkinLabel(skin.name)}
            </span>

            {isActive ? (
              <span
                className="absolute top-1.5 right-1.5 size-2 rounded-full bg-success"
                aria-hidden="true"
              />
            ) : null}

            <span className="absolute top-1.5 left-1.5 flex flex-col gap-1">
              {isFavorite ? (
                <Star className="size-3 fill-warning text-warning" />
              ) : null}
              {capeUrl ? <Flag className="size-3 text-faint" /> : null}
            </span>
          </button>
        </ContextMenuTrigger>
      </Hint>
      <ContextMenuContent>
        <ContextMenuItem
          disabled={!canApply || isActive}
          onSelect={() => onApply(skin.id)}
        >
          <Check />
          {t("manageSkins.apply")}
        </ContextMenuItem>
        <ContextMenuItem onSelect={() => onToggleFavorite(skin.id)}>
          <Star />
          {isFavorite
            ? t("manageSkins.favoriteOff")
            : t("manageSkins.favoriteOn")}
        </ContextMenuItem>
        <ContextMenuSeparator />
        <ContextMenuItem
          variant="destructive"
          disabled={!canDelete}
          onSelect={() => onDelete(skin.id)}
        >
          <Trash2 />
          {t("manageSkins.deleteSkin")}
        </ContextMenuItem>
      </ContextMenuContent>
    </ContextMenu>
  );
}

export function WardrobePanel({
  data,
  setData,
  reload,
  account,
  authData,
  isInternetOnline,
  canUseSkinService,
  onOpenCatalog,
}: {
  data: SkinsData;
  setData: (next: SkinsData) => void;
  reload: () => Promise<SkinsData | null>;
  account: ILocalAccount;
  authData: IAuth;
  isInternetOnline: boolean;
  canUseSkinService: boolean;
  onOpenCatalog: () => void;
}) {
  const { t } = useTranslation();
  const paths = useAtomValue(pathsAtom);
  const bumpRpcSkinVersion = useSetAtom(rpcSkinVersionAtom);

  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<SkinFilter>("all");
  const [sort, setSort] = useState<SkinSort>("recent");
  const [busy, setBusy] = useState<Busy>(null);
  const busyRef = useRef<Busy>(null);
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [publishId, setPublishId] = useState<string | null>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [deleteCapeId, setDeleteCapeId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState<string | null>(null);
  const [isDetailsOpen, setIsDetailsOpen] = useState(false);
  const renameRef = useRef<HTMLInputElement>(null);
  const [photoStart, setPhotoStart] = useState<StudioStart | null>(null);
  const [isPainting, setPainting] = useState(false);

  const accountKey = `${account.type}_${account.nickname}`;
  const [favorites, setFavorites] = useState<string[]>(() =>
    readFavorites(accountKey),
  );

  useEffect(() => {
    setFavorites(readFavorites(accountKey));
  }, [accountKey]);

  const skins = data.skins.skins;
  const isDiscord = account.type === "discord";
  const isMicrosoft = account.type === "microsoft";
  const isElyby = account.type === "elyby";
  const isLittleSkin = account.type === "littleskin";
  const isYggdrasil = account.type === "yggdrasil";
  const serverSite = accountAuthServer(account)?.origin;

  const selectedId = useMemo(
    () => pickSelectedSkinId(skins, data.selectedSkin),
    [skins, data.selectedSkin],
  );
  const selected = useMemo(
    () => skins.find((skin) => skin.id === selectedId) ?? null,
    [skins, selectedId],
  );
  const selectedCape = useMemo(
    () => findCape(data.capes, selected?.capeId),
    [data.capes, selected?.capeId],
  );
  const activeSkin = useMemo(
    () => skins.find((skin) => skin.id === data.activeSkin) ?? null,
    [skins, data.activeSkin],
  );

  const list = useMemo(
    () =>
      buildSkinList({
        skins,
        query,
        filter,
        sort,
        favorites,
        activeSkin: data.activeSkin,
      }),
    [skins, query, filter, sort, favorites, data.activeSkin],
  );
  const counts = useMemo(
    () => countSkinFilters(skins, favorites),
    [skins, favorites],
  );
  const skinKeys = useMemo(
    () => new Set(skins.map((skin) => skin.id)),
    [skins],
  );

  const changes = useMemo(
    () =>
      pendingSkinChanges(
        {
          activeSkin: data.activeSkin,
          activeCape: data.activeCape,
          activeModel: data.activeModel,
        },
        {
          skinId: selected?.id,
          model: selected?.model,
          capeId: selected?.capeId,
        },
      ),
    [data.activeCape, data.activeModel, data.activeSkin, selected],
  );

  const texture = useSkinTexture(selected?.url);

  useEffect(() => {
    setRenameValue(null);
  }, [selected?.id]);

  useEffect(() => {
    if (renameValue !== null) renameRef.current?.focus();
  }, [renameValue]);

  const failureOptions = useMemo(
    () => ({
      channels: ["skins:"],
      fallbackDescription: skinErrorDescription(t),
    }),
    [t],
  );

  const startBusy = useCallback((kind: Exclude<Busy, null>) => {
    if (busyRef.current) return false;
    busyRef.current = kind;
    setBusy(kind);
    return true;
  }, []);

  const endBusy = useCallback(() => {
    busyRef.current = null;
    setBusy(null);
  }, []);

  const runSkinAction = useCallback(
    async (
      kind: Exclude<Busy, null>,
      action: () => Promise<SkinsData | null>,
      errorTitle: string,
      optimistic?: SkinsData,
    ): Promise<boolean> => {
      if (!startBusy(kind)) return false;
      if (optimistic) setData(optimistic);
      try {
        const next = await action();
        if (!next) throw new Error("skins_action_failed");

        setData(next);
        bumpRpcSkinVersion(Date.now());

        return true;
      } catch (error) {
        showFailureToast(errorTitle, error, failureOptions);
        await reload().catch(ignoreFailure);

        return false;
      } finally {
        endBusy();
      }
    },
    [bumpRpcSkinVersion, endBusy, failureOptions, reload, setData, startBusy],
  );

  const withSelected = useCallback(
    (patch: Partial<ISkinEntry>): SkinsData | undefined => {
      if (!selected) return undefined;
      return {
        ...data,
        skins: {
          ...data.skins,
          skins: data.skins.skins.map((skin) =>
            skin.id === selected.id ? { ...skin, ...patch } : skin,
          ),
        },
      };
    },
    [data, selected],
  );

  const handleSelect = useCallback(
    async (skinId: string): Promise<boolean> => {
      if (busyRef.current) return false;
      const previous = data;
      setData({ ...data, selectedSkin: skinId });

      const next = await api.skins.selectSkin(
        authData.uuid,
        account.type,
        skinId,
      );
      if (!next) {
        setData(previous);
        showFailureToast(t("manageSkins.selectError"), null, failureOptions);

        return false;
      }

      setData(next);

      return true;
    },
    [account.type, authData.uuid, data, failureOptions, setData, t],
  );

  const handleToggleFavorite = useCallback(
    (skinId: string) => {
      setFavorites((prev) => {
        const next = toggleFavorite(prev, skinId);
        writeFavorites(accountKey, next);

        return next;
      });
    },
    [accountKey],
  );

  const handleModel = useCallback(
    async (model: "classic" | "slim"): Promise<boolean> => {
      if (!selected || selected.model === model) return false;

      return await runSkinAction(
        "model",
        () => api.skins.changeModel(authData.uuid, account.type, model),
        t("manageSkins.applyError"),
        withSelected({ model }),
      );
    },
    [account.type, authData.uuid, runSkinAction, selected, t, withSelected],
  );

  const handleDetectModel = useCallback(async () => {
    if (!selected) return;

    const detected = await detectModelFromUrl(selected.url);
    if (!detected) {
      toast.error(t("manageSkins.detectFailed"));
      return;
    }

    if (detected === selected.model) {
      toast.success(t("manageSkins.detectSame"));
      return;
    }

    if (!(await handleModel(detected))) return;

    toast.success(t("manageSkins.detectApplied"), {
      subject:
        detected === "slim" ? t("manageSkins.slim") : t("manageSkins.classic"),
    });
  }, [handleModel, selected, t]);

  const handleCape = useCallback(
    async (capeId: string | undefined) => {
      if (busyRef.current || selected?.capeId === capeId) return;
      countFeature("skins.cape");
      await runSkinAction(
        "cape",
        () => api.skins.setCape(authData.uuid, account.type, capeId),
        t("manageSkins.applyError"),
        withSelected({ capeId }),
      );
    },
    [
      account.type,
      authData.uuid,
      runSkinAction,
      selected?.capeId,
      t,
      withSelected,
    ],
  );

  const handleApply = useCallback(
    async (skinId?: string) => {
      const target = skinId ?? selected?.id;
      if (!target || !canUseSkinService || busyRef.current) return;
      countFeature("skins.apply");

      if (skinId && skinId !== selected?.id) {
        if (!(await handleSelect(skinId))) return;
      }

      await runSkinAction(
        "apply",
        () => api.skins.uploadSkin(authData.uuid, account.type, target),
        t("manageSkins.applyError"),
      );
    },
    [
      account.type,
      authData.uuid,
      canUseSkinService,
      handleSelect,
      runSkinAction,
      selected?.id,
      t,
    ],
  );

  const handleReset = useCallback(async () => {
    await runSkinAction(
      "reset",
      () => api.skins.resetSkin(authData.uuid, account.type),
      t("manageSkins.applyError"),
    );
  }, [account.type, authData.uuid, runSkinAction, t]);

  const handleRegenerate = useCallback(async () => {
    await runSkinAction(
      "regenerate",
      () => api.skins.regenerateSkin(authData.uuid, account.type),
      t("manageSkins.applyError"),
    );
  }, [account.type, authData.uuid, runSkinAction, t]);

  const handleDelete = useCallback(async () => {
    if (!deleteId) return;

    await runSkinAction(
      "delete",
      () => api.skins.deleteSkin(authData.uuid, account.type, deleteId, "skin"),
      t("manageSkins.deleteError"),
    );
    setDeleteId(null);
  }, [account.type, authData.uuid, deleteId, runSkinAction, t]);

  const handleDeleteCape = useCallback(async () => {
    if (!deleteCapeId) return;

    await runSkinAction(
      "delete",
      () =>
        api.skins.deleteSkin(authData.uuid, account.type, deleteCapeId, "cape"),
      t("manageSkins.deleteError"),
    );
    setDeleteCapeId(null);
  }, [account.type, authData.uuid, deleteCapeId, runSkinAction, t]);

  const handleRename = useCallback(async () => {
    const nextName = renameValue?.trim() ?? "";
    if (!selected || !nextName || nextName === selected.name) {
      setRenameValue(null);
      return;
    }

    const taken = skins.some(
      (skin) => skin.id !== selected.id && skin.name === nextName,
    );
    if (taken) {
      toast.error(t("manageSkins.renameTaken"));
      return;
    }

    const next = await api.skins.renameSkin(
      authData.uuid,
      account.type,
      selected.id,
      nextName,
    );
    if (!next) {
      showFailureToast(t("manageSkins.renameError"), null, failureOptions);
      return;
    }

    setData(next);
    setRenameValue(null);
  }, [
    account.type,
    authData.uuid,
    failureOptions,
    renameValue,
    selected,
    setData,
    skins,
    t,
  ]);

  const handleImport = useCallback(
    async (request: AddSkinRequest) => {
      countFeature(
        request.source === "file"
          ? "skins.importFile"
          : request.source === "link"
            ? "skins.importLink"
            : "skins.importNick",
      );
      if (!startBusy("import")) return false;
      try {
        let next: SkinsData | null = null;

        if (request.source === "file" && request.filePath) {
          next = await api.skins.importByFile(
            authData.uuid,
            account.type,
            request.filePath,
            request.type,
          );
        } else if (request.source === "nick" && request.value) {
          next = await api.skins.importByNickname(
            authData.uuid,
            account.type,
            request.value,
          );
        } else if (request.value) {
          next = await api.skins.importByUrl(
            authData.uuid,
            account.type,
            request.value,
            request.type,
          );
        }

        if (!next) {
          showFailureToast(t("manageSkins.importError"), null, failureOptions);
          return false;
        }

        setData(next);
        toast.success(t("manageSkins.imported"));
        return true;
      } catch (error) {
        showFailureToast(t("manageSkins.importError"), error, failureOptions);
        return false;
      } finally {
        endBusy();
      }
    },
    [
      account.type,
      authData.uuid,
      endBusy,
      failureOptions,
      setData,
      startBusy,
      t,
    ],
  );

  const handlePublish = useCallback(
    async ({
      name,
      type,
      tags,
    }: {
      name: string;
      type: PublishType;
      tags: string[];
    }) => {
      if (!publishId || !account.accessToken) return;

      if (!startBusy("publish")) return;
      countFeature("skins.publish");
      try {
        const result = await api.skins.publishCommunity(
          authData.uuid,
          account.type,
          publishId,
          account.accessToken,
          name || undefined,
          type,
          tags.join(","),
        );

        if (result.ok) {
          toast.success(t("manageSkins.publishPending"));
          setPublishId(null);
          return;
        }

        if (result.error === "duplicate") {
          toast.error(
            result.dupStatus === "rejected"
              ? t("manageSkins.publishRejectedNoReason")
              : t("manageSkins.publishDuplicate"),
            result.dupStatus === "rejected" && result.reason
              ? {
                  description: t("manageSkins.publishRejected", {
                    reason: result.reason,
                  }),
                }
              : undefined,
          );
          return;
        }

        if (result.error === "limit") {
          toast.error(t("manageSkins.publishLimit"), {
            description: t("manageSkins.publishLimitHint"),
          });
          return;
        }

        showFailureToast(t("manageSkins.publishError"), undefined, {
          channels: ["skins:"],
          fallbackDescription: result.error
            ? t(`manageSkins.errors.${result.error}`, { defaultValue: "" }) ||
              t("errors.serverCode", { code: result.error })
            : undefined,
        });
      } finally {
        endBusy();
      }
    },
    [
      account.accessToken,
      account.type,
      authData.uuid,
      endBusy,
      publishId,
      startBusy,
      t,
    ],
  );

  const handleExport = useCallback(async () => {
    if (!selected || !startBusy("export")) return;

    try {
      const bytes = await fetchTextureBytes(selected.url);
      if (!bytes) throw new Error("texture_unavailable");

      const folder = api.path.join(paths.launcher, "skins", "export");
      await api.fs.ensure(folder);

      const target = api.path.join(
        folder,
        exportFileName(selected.name, selected.hash),
      );
      const written = await api.fs.writeFile(target, bytes);
      if (!written) throw new Error("export_failed");

      toast.success(t("manageSkins.exportDone"), {
        subject: selected.name,
        action: {
          label: t("manageSkins.openFolder"),
          onClick: () => void api.shell.openPath(folder).catch(ignoreFailure),
        },
      });
    } catch (error) {
      showFailureToast(t("manageSkins.exportError"), error, failureOptions);
    } finally {
      endBusy();
    }
  }, [endBusy, failureOptions, paths.launcher, selected, startBusy, t]);

  const handlePainted = useCallback(
    async (bytes: Uint8Array, model: "classic" | "slim"): Promise<boolean> => {
      if (!selected || !startBusy("import")) return false;

      const folder = api.path.join(paths.launcher, "skins", "painted");
      const target = api.path.join(folder, "painted.png");
      try {
        await api.fs.ensure(folder);
        if (!(await api.fs.writeFile(target, bytes))) {
          throw new Error("export_failed");
        }

        const imported = await api.skins.importByFile(
          authData.uuid,
          account.type,
          target,
          "skin",
        );
        if (!imported) throw new Error("skins_action_failed");

        setData(imported);
        const known = new Set(skins.map((skin) => skin.id));
        const added = imported.skins.skins.find((skin) => !known.has(skin.id));
        if (added) {
          const owner = [authData.uuid, account.type] as const;
          let next = await api.skins.renameSkin(
            ...owner,
            added.id,
            paintedName(
              selected.name,
              skins.map((skin) => skin.name),
              t("skin3d.paint.copyName"),
            ),
          );
          next = (await api.skins.selectSkin(...owner, added.id)) ?? next;
          if (added.model !== model) {
            next = (await api.skins.changeModel(...owner, model)) ?? next;
          }
          if (selected.capeId) {
            next = (await api.skins.setCape(...owner, selected.capeId)) ?? next;
          }
          if (next) setData(next);
        }
        toast.success(t("manageSkins.imported"));

        return true;
      } catch (error) {
        showFailureToast(t("skin3d.paint.saveFailed"), error, failureOptions);

        return false;
      } finally {
        void api.fs.rimraf(target).catch(ignoreFailure);
        endBusy();
      }
    },
    [
      account.type,
      authData.uuid,
      endBusy,
      failureOptions,
      paths.launcher,
      selected,
      setData,
      skins,
      startBusy,
      t,
    ],
  );

  const deleteTarget = useMemo(
    () => skins.find((skin) => skin.id === deleteId) ?? null,
    [deleteId, skins],
  );
  const deleteCapeTarget = useMemo(
    () => findCape(data.capes, deleteCapeId ?? undefined),
    [data.capes, deleteCapeId],
  );

  const isApplied = changes.length === 0 && Boolean(selected);
  const isFavorite = Boolean(selected && favorites.includes(selected.id));
  const isBusy = busy !== null;

  return (
    <div className="flex h-full min-h-0 flex-col gap-3">
      <div className="flex shrink-0 items-center gap-2">
        <SearchField
          className="min-w-40 flex-1"
          value={query}
          onValueChange={setQuery}
          placeholder={t("manageSkins.searchOwn")}
          aria-label={t("manageSkins.searchOwn")}
        />

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="outline" size="sm">
              {t(`manageSkins.filter_${filter}`)}
              <span className="text-faint tabular-nums">{counts[filter]}</span>
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuRadioGroup
              value={filter}
              onValueChange={(value) => setFilter(value as SkinFilter)}
            >
              {SKIN_FILTERS.map((value) => (
                <DropdownMenuRadioItem key={value} value={value}>
                  {t(`manageSkins.filter_${value}`)}
                  <span className="ml-auto pl-3 text-faint tabular-nums">
                    {counts[value]}
                  </span>
                </DropdownMenuRadioItem>
              ))}
            </DropdownMenuRadioGroup>
          </DropdownMenuContent>
        </DropdownMenu>

        <SortMenu
          value={sort}
          options={SKIN_SORTS.map((value) => ({
            value,
            label: t(`manageSkins.sortOwn_${value}`),
          }))}
          onChange={setSort}
        />

        <Button variant="outline" size="sm" onClick={() => setIsAddOpen(true)}>
          <Plus />
          {t("common.add")}
        </Button>
      </div>

      <div className="grid min-h-0 flex-1 gap-3 lg:grid-cols-[minmax(0,5fr)_minmax(0,4fr)_300px]">
        {list.length === 0 ? (
          <Empty className="surface-lit min-h-0 rounded-xl bg-surface-2">
            <EmptyHeader>
              <GrubieMedia
                icon={Shirt}
                mood={skins.length === 0 ? "paint" : "search"}
              />
              <EmptyTitle>
                {skins.length === 0
                  ? t("manageSkins.emptyTitle")
                  : t("manageSkins.noMatches")}
              </EmptyTitle>
              <EmptyDescription>
                {skins.length === 0
                  ? t("manageSkins.emptyHint")
                  : t("manageSkins.noMatchesHint")}
              </EmptyDescription>
            </EmptyHeader>
            {skins.length === 0 ? (
              <EmptyContent className="flex-row justify-center">
                <Button size="sm" onClick={() => setIsAddOpen(true)}>
                  <Plus />
                  {t("manageSkins.addSkin")}
                </Button>
                <Button size="sm" variant="outline" onClick={onOpenCatalog}>
                  <LayoutGrid />
                  {t("manageSkins.openCatalog")}
                </Button>
              </EmptyContent>
            ) : null}
          </Empty>
        ) : (
          <ScrollArea className="surface-lit min-h-0 rounded-xl bg-surface-2">
            <div
              role="listbox"
              aria-label={t("manageSkins.tabMine")}
              className="grid grid-cols-[repeat(auto-fill,minmax(104px,1fr))] gap-2 p-2.5"
              onKeyDown={(event) => {
                if (event.key !== "Delete" || event.repeat || isBusy) return;
                if (!canDeleteSkin(selected, { activeSkin: data.activeSkin }))
                  return;
                event.preventDefault();
                if (selected) setDeleteId(selected.id);
              }}
            >
              <RemovalList sourceKeys={skinKeys}>
                {list.map((skin) => (
                  <RemovalItem key={skin.id} itemKey={skin.id}>
                    <SkinTile
                      skin={skin}
                      isSelected={skin.id === selectedId}
                      isActive={skin.id === data.activeSkin}
                      isFavorite={favorites.includes(skin.id)}
                      capeUrl={findCape(data.capes, skin.capeId)?.url}
                      canApply={
                        canUseSkinService &&
                        !isElyby &&
                        !isLittleSkin &&
                        !isYggdrasil
                      }
                      canDelete={canDeleteSkin(skin, {
                        activeSkin: data.activeSkin,
                      })}
                      onSelect={(id) => void handleSelect(id)}
                      onApply={(id) => void handleApply(id)}
                      onToggleFavorite={handleToggleFavorite}
                      onDelete={setDeleteId}
                    />
                  </RemovalItem>
                ))}
              </RemovalList>
            </div>
          </ScrollArea>
        )}

        <SkinStage
          className="surface-lit min-h-0"
          skinUrl={selected?.url}
          capeUrl={selectedCape?.url}
          model={selected?.model ?? "auto"}
          nickname={account.nickname}
          minHeight={240}
          canCompare
          compareWith={
            activeSkin && activeSkin.id !== selected?.id
              ? {
                  skinUrl: activeSkin.url,
                  capeUrl: findCape(data.capes, activeSkin.capeId)?.url,
                  model: activeSkin.model,
                }
              : null
          }
          onPhoto={setPhotoStart}
          badges={
            <>
              <Badge
                variant="secondary"
                className="rounded-lg bg-surface-3 text-muted-foreground"
              >
                {selected?.model === "slim"
                  ? t("manageSkins.slim")
                  : t("manageSkins.classic")}
              </Badge>
              {texture.status === "ready" && texture.texture.info.legacy ? (
                <Badge
                  variant="secondary"
                  className="rounded-lg bg-surface-3 text-warning tabular-nums"
                >
                  {t("manageSkins.legacyFormat")}
                </Badge>
              ) : null}
            </>
          }
        />

        <div className="surface-lit flex min-h-0 flex-col gap-2 overflow-hidden rounded-xl bg-surface-2 p-3">
          <div className="flex min-w-0 items-center gap-1">
            <Shirt className="mr-1 size-4 shrink-0 text-muted-foreground" />
            {renameValue === null ? (
              <>
                <Hint
                  content={selected?.name}
                  variant="text"
                  truncatedOnly={
                    !selected || !isGeneratedSkinName(selected.name)
                  }
                >
                  <p
                    className={cn(
                      "min-w-0 flex-1 truncate text-sm font-semibold",
                      selected && isGeneratedSkinName(selected.name)
                        ? "font-mono text-muted-foreground"
                        : null,
                    )}
                  >
                    {selected
                      ? shortSkinLabel(selected.name, 12)
                      : t("manageSkins.selectedSkin")}
                  </p>
                </Hint>
                <Hint
                  content={
                    isFavorite
                      ? t("manageSkins.favoriteOff")
                      : t("manageSkins.favoriteOn")
                  }
                >
                  <Button
                    size="icon-sm"
                    variant="ghost"
                    disabled={!selected}
                    aria-pressed={isFavorite}
                    aria-label={
                      isFavorite
                        ? t("manageSkins.favoriteOff")
                        : t("manageSkins.favoriteOn")
                    }
                    onClick={() =>
                      selected && handleToggleFavorite(selected.id)
                    }
                  >
                    <Star
                      className={cn(isFavorite && "fill-warning text-warning")}
                    />
                  </Button>
                </Hint>
                <Hint content={t("manageSkins.rename")}>
                  <Button
                    size="icon-sm"
                    variant="ghost"
                    disabled={!selected}
                    aria-label={t("manageSkins.rename")}
                    onClick={() => setRenameValue(selected?.name ?? "")}
                  >
                    <Pencil />
                  </Button>
                </Hint>
              </>
            ) : (
              <Input
                ref={renameRef}
                value={renameValue}
                maxLength={40}
                className="h-7"
                onChange={(event) => setRenameValue(event.target.value)}
                onBlur={() => void handleRename()}
                onKeyDown={(event) => {
                  if (event.key === "Enter") void handleRename();
                  if (event.key === "Escape") setRenameValue(null);
                }}
              />
            )}
          </div>

          <div className="grid gap-1.5">
            <span className="text-xs font-medium text-muted-foreground">
              {t("manageSkins.model")}
            </span>
            <div className="flex items-center gap-1.5">
              <SegmentedControl
                value={selected?.model === "slim" ? "slim" : "classic"}
                ariaLabel={t("manageSkins.model")}
                disabled={!selected}
                stretch
                className="min-w-0 flex-1"
                options={[
                  { value: "classic", label: t("manageSkins.classic") },
                  { value: "slim", label: t("manageSkins.slim") },
                ]}
                onChange={(value) => void handleModel(value)}
              />
              <Hint content={t("manageSkins.detectModel")}>
                <Button
                  size="icon-sm"
                  variant="ghost"
                  disabled={!selected}
                  aria-label={t("manageSkins.detectModel")}
                  onClick={() => void handleDetectModel()}
                >
                  <ScanSearch />
                </Button>
              </Hint>
            </div>
          </div>

          <button
            type="button"
            aria-expanded={isDetailsOpen}
            onClick={() => setIsDetailsOpen((open) => !open)}
            className="flex h-6 shrink-0 items-center gap-1 self-start rounded-lg text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
          >
            {t("manageSkins.details")}
            <ChevronDown
              className={cn(
                "size-3.5 transition-transform",
                isDetailsOpen && "rotate-180",
              )}
            />
          </button>

          <Collapse show={isDetailsOpen}>
            <KeyValue
              className="shrink-0"
              items={[
                {
                  id: "resolution",
                  label: t("manageSkins.metaResolution"),
                  value: (
                    <span className="whitespace-nowrap tabular-nums">
                      {texture.status === "ready"
                        ? `${texture.texture.info.width}×${texture.texture.info.height}`
                        : "—"}
                    </span>
                  ),
                },
                {
                  id: "format",
                  label: t("manageSkins.metaFormat"),
                  value:
                    texture.status === "ready"
                      ? texture.texture.info.legacy
                        ? t("manageSkins.metaFormatLegacy")
                        : t("manageSkins.metaFormatModern")
                      : "—",
                },
                {
                  id: "hash",
                  label: t("manageSkins.metaId"),
                  value: selected ? selected.hash.slice(0, 12) : "—",
                  mono: Boolean(selected),
                  hint: selected ? t("common.copy") : undefined,
                  onSelect: selected
                    ? () => void copyWithFeedback(selected.hash)
                    : undefined,
                },
              ]}
            />
          </Collapse>

          <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-1.5">
            <div className="flex shrink-0 items-center justify-between gap-2">
              <span className="text-xs font-medium text-muted-foreground">
                {t("manageSkins.cape")}
              </span>
              <span className="shrink-0 text-xs whitespace-nowrap text-faint tabular-nums">
                {data.capes.length}
              </span>
            </div>
            <div className="grid min-h-0 min-w-0 flex-1 grid-cols-[repeat(auto-fill,minmax(44px,1fr))] content-start gap-1.5 overflow-y-auto">
              <Hint content={t("manageSkins.noCape")}>
                <button
                  type="button"
                  disabled={!selected}
                  aria-label={t("manageSkins.noCape")}
                  onClick={() => void handleCape(undefined)}
                  className={cn(
                    "flex h-16 w-full items-center justify-center rounded-lg text-muted-foreground transition-colors disabled:opacity-50",
                    selectedCape
                      ? "bg-surface-3 hover:bg-accent"
                      : "bg-row-selected text-foreground",
                  )}
                >
                  <X className="size-4" />
                </button>
              </Hint>

              {data.capes.map((cape: ICape) => (
                <Hint
                  key={cape.id}
                  content={capeLabel(cape, t("manageSkins.cape"))}
                >
                  <button
                    type="button"
                    disabled={!selected}
                    aria-label={capeLabel(cape, t("manageSkins.cape"))}
                    onClick={() => void handleCape(cape.id)}
                    className={cn(
                      "h-16 w-full overflow-hidden rounded-lg p-0.5 transition-colors disabled:opacity-50",
                      cape.id === selectedCape?.id
                        ? "bg-row-selected"
                        : "bg-surface-3 hover:bg-accent",
                    )}
                  >
                    <img
                      src={resolveLocalImage(cape.cape || cape.url)}
                      alt=""
                      loading="lazy"
                      className="h-full w-full object-contain [image-rendering:pixelated]"
                    />
                  </button>
                </Hint>
              ))}
            </div>
          </div>

          {!isApplied && activeSkin && selected ? (
            <div className="flex shrink-0 items-center gap-2 rounded-lg bg-surface-3 px-2 py-1.5">
              <SkinHead url={activeSkin.url} size={28} />
              <ArrowRight className="size-3.5 shrink-0 text-faint" />
              <SkinHead url={selected.url} size={28} />
              <Hint
                content={changes
                  .map((change) => t(`manageSkins.change_${change}`))
                  .join(" · ")}
                variant="text"
                truncatedOnly
              >
                <span className="min-w-0 flex-1 truncate text-xs text-muted-foreground">
                  {changes
                    .map((change) => t(`manageSkins.change_${change}`))
                    .join(" · ")}
                </span>
              </Hint>
            </div>
          ) : null}

          <div className="grid shrink-0 gap-2">
            {isElyby || isLittleSkin || isYggdrasil ? (
              <div className="grid gap-1.5 rounded-lg bg-surface-3 p-2.5">
                <p className="text-xs text-muted-foreground">
                  {t(
                    isYggdrasil
                      ? "manageSkins.yggdrasilReadOnly"
                      : isLittleSkin
                        ? "manageSkins.littleskinReadOnly"
                        : "manageSkins.elybyReadOnly",
                  )}
                </p>
                {(!isYggdrasil || serverSite) && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() =>
                      void api.shell
                        .openExternal(
                          isYggdrasil && serverSite
                            ? serverSite
                            : isLittleSkin
                              ? LITTLESKIN_CLOSET_URL
                              : ELYBY_SKINS_URL,
                        )
                        .catch(ignoreFailure)
                    }
                  >
                    <ExternalLink />
                    {t(
                      isYggdrasil
                        ? "manageSkins.yggdrasilOpenSite"
                        : isLittleSkin
                          ? "manageSkins.littleskinOpenSite"
                          : "manageSkins.elybyOpenSite",
                    )}
                  </Button>
                )}
              </div>
            ) : isApplied ? (
              <div className="flex h-9 items-center justify-center gap-1.5 rounded-lg bg-surface-3 text-sm font-medium text-foreground">
                <Check className="size-4 text-success" />
                {t("manageSkins.applied")}
              </div>
            ) : (
              <>
                <Button
                  disabled={!selected || !canUseSkinService}
                  aria-busy={busy === "apply"}
                  onClick={() => void handleApply()}
                >
                  {busy === "apply" ? (
                    <Loader2 className="animate-spin" />
                  ) : null}
                  {t("manageSkins.apply")}
                </Button>
                {canUseSkinService ? null : (
                  <p className="text-xs text-warning">
                    {t("manageSkins.applyUnavailable")}
                  </p>
                )}
              </>
            )}

            <div className="flex gap-1.5">
              <Button
                variant="outline"
                size="sm"
                className="flex-1"
                disabled={
                  !selected || !isInternetOnline || !account.accessToken
                }
                onClick={() => selected && setPublishId(selected.id)}
              >
                <Globe />
                {t("manageSkins.publish")}
              </Button>

              <Hint content={t("skin3d.paint.open")}>
                <Button
                  variant="outline"
                  size="icon-sm"
                  disabled={!selected}
                  aria-label={t("skin3d.paint.open")}
                  onClick={() => setPainting(true)}
                >
                  <Brush />
                </Button>
              </Hint>

              <Hint content={t("manageSkins.export")}>
                <Button
                  variant="outline"
                  size="icon-sm"
                  disabled={!selected}
                  aria-label={t("manageSkins.export")}
                  onClick={() => void handleExport()}
                >
                  {busy === "export" ? (
                    <Loader2 className="animate-spin" />
                  ) : (
                    <Download />
                  )}
                </Button>
              </Hint>

              <DropdownMenu>
                <Hint content={t("common.more")}>
                  <DropdownMenuTrigger asChild>
                    <Button
                      variant="outline"
                      size="icon-sm"
                      aria-label={t("common.more")}
                    >
                      <Ellipsis />
                    </Button>
                  </DropdownMenuTrigger>
                </Hint>
                <DropdownMenuContent align="end">
                  {isMicrosoft ? (
                    <DropdownMenuItem
                      disabled={!canUseSkinService}
                      onSelect={() => void handleReset()}
                    >
                      <RotateCcw />
                      {t("manageSkins.reset")}
                    </DropdownMenuItem>
                  ) : null}
                  {isDiscord ? (
                    <DropdownMenuItem
                      disabled={!canUseSkinService}
                      onSelect={() => void handleRegenerate()}
                    >
                      <RefreshCw />
                      {t("manageSkins.regenerate")}
                    </DropdownMenuItem>
                  ) : null}
                  {isDiscord && selectedCape ? (
                    <DropdownMenuItem
                      variant="destructive"
                      disabled={selectedCape.id === data.activeCape}
                      onSelect={() => setDeleteCapeId(selectedCape.id)}
                    >
                      <Trash2 />
                      {t("manageSkins.deleteCape")}
                    </DropdownMenuItem>
                  ) : null}
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    variant="destructive"
                    disabled={
                      !canDeleteSkin(selected, { activeSkin: data.activeSkin })
                    }
                    onSelect={() => selected && setDeleteId(selected.id)}
                  >
                    <Trash2 />
                    {t("manageSkins.deleteSkin")}
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </div>
        </div>
      </div>

      <AddSkinDialog
        open={isAddOpen}
        onOpenChange={setIsAddOpen}
        allowCape={isDiscord}
        isOnline={isInternetOnline}
        busy={busy === "import"}
        playerSkinUrl={activeSkin?.url}
        onSubmit={handleImport}
        onOpenCatalog={() => {
          setIsAddOpen(false);
          onOpenCatalog();
        }}
      />

      {photoStart ? (
        <PhotoStudio start={photoStart} onClose={() => setPhotoStart(null)} />
      ) : null}

      {isPainting && selected ? (
        <SkinPainter
          skin={selected}
          onSave={handlePainted}
          onClose={() => setPainting(false)}
        />
      ) : null}

      <PublishSkinDialog
        skin={skins.find((skin) => skin.id === publishId) ?? null}
        cape={findCape(
          data.capes,
          skins.find((skin) => skin.id === publishId)?.capeId,
        )}
        busy={busy === "publish"}
        onClose={() => setPublishId(null)}
        onPublish={handlePublish}
      />

      {deleteCapeTarget ? (
        <Confirmation
          title={t("manageSkins.deleteCapeQuestion", {
            name: capeLabel(deleteCapeTarget, t("manageSkins.cape")),
          })}
          reversible={false}
          content={[
            {
              text: t("manageSkins.deleteCapeConfirm", {
                name: capeLabel(deleteCapeTarget, t("manageSkins.cape")),
              }),
            },
          ]}
          onClose={() => setDeleteCapeId(null)}
          buttons={[
            {
              text: t("common.cancel"),
              color: "secondary",
              onClick: () => setDeleteCapeId(null),
            },
            {
              text: t("common.delete"),
              color: "danger",
              onClick: () => handleDeleteCape(),
            },
          ]}
        />
      ) : null}

      {deleteTarget ? (
        <Confirmation
          title={t("manageSkins.deleteSkinQuestion", {
            name: deleteTarget.name,
          })}
          reversible={false}
          content={[{ text: t("manageSkins.deleteSkinLoss") }]}
          onClose={() => setDeleteId(null)}
          buttons={[
            {
              text: t("common.cancel"),
              color: "secondary",
              onClick: () => setDeleteId(null),
            },
            {
              text: t("common.delete"),
              color: "danger",
              onClick: () => handleDelete(),
            },
          ]}
        />
      ) : null}
    </div>
  );
}
