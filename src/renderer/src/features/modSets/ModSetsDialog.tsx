import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "@renderer/utilities/toast";
import {
  CircleAlert,
  Download,
  Layers,
  Loader2,
  Plus,
  Star,
  Trash2,
} from "@/components/icons";
import { Skeleton } from "@/components/ui/skeleton";
import { Hint } from "@renderer/components/Hint";
import {
  RemovalItem,
  RemovalList,
} from "@renderer/components/RemovalCollapse";
import { segmentKeyTarget } from "@renderer/components/SegmentedControl";
import { showFailureToast } from "@renderer/utilities/failures";
import { showUndoToast } from "@renderer/utilities/undoToast";
import type { ILocalProject } from "@/types/ModManager";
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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { getLoaderInfo } from "@renderer/components/Loaders";
import type { PortTarget } from "@renderer/features/port/analyzePort";
import { PortPreview } from "@renderer/features/port/PortPreview";
import { type PortItem, portedProjects } from "@renderer/features/port/portPlan";
import {
  findSetByName,
  isFavoritesSet,
  normalizeSetName,
  parseCollectionRef,
  projectsAsSetItems,
  toSetItems,
} from "./modSets";
import {
  deleteModSet,
  restoreModSet,
  saveModSet,
  saveSetItems,
  useModSets,
} from "./modSetsStore";
import { resolveModSet } from "./resolveModSet";
import { countFeature } from "@renderer/features/usage/usage";

export type ModSetsDialogMode =
  | { kind: "save"; mods: ILocalProject[]; defaultName: string }
  | { kind: "apply"; selectedId?: string }
  | { kind: "import"; link?: string };

const api = window.api;

function ImportCollectionView({
  initialLink,
  onImported,
  onClose,
}: {
  initialLink?: string;
  onImported: (setId: string) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const [link, setLink] = useState(initialLink ?? "");
  const [isImporting, setIsImporting] = useState(false);
  const ref = parseCollectionRef(link);

  const runImport = async () => {
    if (!ref || isImporting) return;
    setIsImporting(true);
    try {
      const collection = await api.modManager.modrinthCollection(ref);
      if (!collection) {
        toast.warning(t("modSets.collectionNotFound"));
        return;
      }
      const items = projectsAsSetItems(collection.projects);
      if (items.length === 0) {
        toast.warning(t("modSets.collectionEmpty"), {
          subject: collection.name || undefined,
          description: t("modSets.collectionEmptyHint"),
        });
        return;
      }
      const set = await saveSetItems(
        collection.name || t("modSets.collectionDefaultName"),
        items,
      );
      if (!set) {
        showFailureToast(t("modSets.saveFailed"), undefined, {
          channels: ["fs:writeJSON"],
        });
        return;
      }
      countFeature("modSets.collection");
      toast.success(
        t("modSets.collectionImported", { count: items.length }),
        { subject: set.name },
      );
      onImported(set.id);
    } catch (error) {
      showFailureToast(t("modSets.collectionFailed"), error, {
        channels: ["modManager:modrinthCollection", "service:modrinth"],
      });
    } finally {
      setIsImporting(false);
    }
  };

  return (
    <>
      <DialogHeader className="min-w-0">
        <DialogTitle>{t("modSets.importTitle")}</DialogTitle>
        <DialogDescription>{t("modSets.importDescription")}</DialogDescription>
      </DialogHeader>

      <form
        className="flex min-w-0 flex-col gap-1.5"
        onSubmit={(event) => {
          event.preventDefault();
          void runImport();
        }}
      >
        <Label htmlFor="mod-set-collection">{t("modSets.collectionLink")}</Label>
        <Input
          id="mod-set-collection"
          autoFocus
          value={link}
          placeholder="https://modrinth.com/collection/…"
          onChange={(event) => setLink(event.target.value)}
        />
        {link.trim() && !ref && (
          <p className="text-xs text-destructive">
            {t("modSets.collectionInvalid")}
          </p>
        )}
      </form>

      <DialogFooter>
        <Button variant="outline" onClick={onClose}>
          {t("common.cancel")}
        </Button>
        <Button disabled={!ref || isImporting} onClick={() => void runImport()}>
          {isImporting ? <Loader2 className="animate-spin" /> : <Download />}
          {t("modSets.importAction")}
        </Button>
      </DialogFooter>
    </>
  );
}

function SaveSetView({
  mods,
  defaultName,
  onClose,
}: {
  mods: ILocalProject[];
  defaultName: string;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const sets = useModSets();
  const [name, setName] = useState(defaultName);
  const [isSaving, setIsSaving] = useState(false);
  const count = useMemo(() => toSetItems(mods).length, [mods]);
  const existing = sets ? findSetByName(sets, name) : undefined;
  const canSave = count > 0 && !!normalizeSetName(name) && !isSaving;

  const save = async () => {
    if (!canSave) return;
    setIsSaving(true);
    const set = await saveModSet(name, mods);
    setIsSaving(false);
    if (set) countFeature("modSets.save");

    if (!set) {
      showFailureToast(t("modSets.saveFailed"), undefined, {
        channels: ["fs:writeJSON"],
      });
      return;
    }
    toast.success(t("modSets.saved"), { subject: set.name });
    onClose();
  };

  return (
    <>
      <DialogHeader className="min-w-0">
        <DialogTitle>{t("modSets.saveTitle")}</DialogTitle>
        <DialogDescription>{t("modSets.saveDescription")}</DialogDescription>
      </DialogHeader>

      <form
        className="flex min-w-0 flex-col gap-1.5"
        onSubmit={(event) => {
          event.preventDefault();
          void save();
        }}
      >
        <Label htmlFor="mod-set-name">{t("modSets.name")}</Label>
        <Input
          id="mod-set-name"
          autoFocus
          value={name}
          maxLength={64}
          placeholder={t("modSets.namePlaceholder")}
          onChange={(event) => setName(event.target.value)}
        />
        <p className="text-xs text-muted-foreground">
          {count === 0
            ? t("modSets.nothingToSave")
            : existing
              ? t("modSets.mergeHint", { name: existing.name, count })
              : t("modSets.saveCount", { count })}
        </p>
      </form>

      <DialogFooter>
        <Button variant="outline" onClick={onClose}>
          {t("common.cancel")}
        </Button>
        <Button disabled={!canSave} onClick={() => void save()}>
          {isSaving ? <Loader2 className="animate-spin" /> : <Layers />}
          {t("modSets.save")}
        </Button>
      </DialogFooter>
    </>
  );
}

function ApplySetView({
  target,
  installed,
  initialSelectedId,
  onAdd,
  onClose,
}: {
  target: PortTarget;
  installed: ILocalProject[];
  initialSelectedId?: string;
  onAdd: (projects: ILocalProject[]) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const sets = useModSets();
  const [selectedId, setSelectedId] = useState<string | null>(
    initialSelectedId ?? null,
  );
  const [items, setItems] = useState<PortItem[] | null>(null);
  const [isResolving, setIsResolving] = useState(false);
  const [failed, setFailed] = useState(false);
  const requestRef = useRef(0);

  const selected = sets?.find((set) => set.id === selectedId) ?? null;
  const targetLabel = `${target.minecraftVersion} ${getLoaderInfo(target.loader).name}`;
  const toAdd = useMemo(() => (items ? portedProjects(items) : []), [items]);

  useEffect(() => {
    const requestId = ++requestRef.current;
    setItems(null);
    setFailed(false);
    if (!selected) {
      setIsResolving(false);
      return;
    }

    setIsResolving(true);
    resolveModSet(selected, target, installed)
      .then((result) => {
        if (requestId === requestRef.current) setItems(result);
      })
      .catch(() => {
        if (requestId === requestRef.current) setFailed(true);
      })
      .finally(() => {
        if (requestId === requestRef.current) setIsResolving(false);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected?.id, selected?.updatedAt]);

  const saveFailed = () =>
    showFailureToast(t("modSets.saveFailed"), undefined, {
      channels: ["fs:writeJSON"],
    });

  const remove = async (id: string) => {
    const index = sets?.findIndex((set) => set.id === id) ?? -1;
    const removed = index >= 0 ? sets?.[index] : undefined;
    if (!removed) return;
    if (selectedId === id) setSelectedId(null);
    if (!(await deleteModSet(id))) {
      saveFailed();
      return;
    }

    showUndoToast(
      t("modSets.deleted"),
      async () => {
        if (!(await restoreModSet(removed, index))) saveFailed();
      },
      {
        subject: isFavoritesSet(removed)
          ? t("modSets.favorites")
          : removed.name,
      },
    );
  };

  const setIds = useMemo(
    () => new Set((sets ?? []).map((set) => set.id)),
    [sets],
  );

  return (
    <>
      <DialogHeader className="min-w-0">
        <DialogTitle>{t("modSets.applyTitle")}</DialogTitle>
        <DialogDescription>
          {t("modSets.applyDescription", { target: targetLabel })}
        </DialogDescription>
      </DialogHeader>

      <DialogBody className="flex min-w-0 flex-col gap-3">
        {!sets ? (
          <div className="flex flex-col gap-1">
            <Skeleton className="h-9 w-full rounded-lg" />
            <Skeleton className="h-9 w-full rounded-lg" />
          </div>
        ) : sets.length === 0 ? (
          <p className="py-4 text-center text-body text-muted-foreground">
            {t("modSets.empty")}
          </p>
        ) : (
          <div
            role="listbox"
            aria-label={t("modSets.title")}
            className="flex max-h-40 flex-col gap-1 overflow-y-auto"
            onKeyDown={(event) => {
              const current = sets.findIndex((set) => set.id === selectedId);
              const target = segmentKeyTarget(
                event.key,
                current,
                sets.map(() => true),
              );
              if (target === null) return;
              event.preventDefault();
              setSelectedId(sets[target].id);
              event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="option"]').item(target)?.focus();
            }}
          >
            <RemovalList sourceKeys={setIds}>
              {sets.map((set) => (
                <RemovalItem key={set.id} itemKey={set.id}>
                  <div className="flex min-w-0 items-center gap-1">
                    <button
                      type="button"
                      role="option"
                      aria-selected={set.id === selectedId}
                      onClick={() => setSelectedId(set.id)}
                      onKeyDown={(event) => {
                        if (event.key !== "Delete") return;
                        event.preventDefault();
                        void remove(set.id);
                      }}
                      className={cn(
                        "flex h-9 min-w-0 flex-1 items-center gap-2 rounded-lg px-2.5 text-left transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                        set.id === selectedId
                          ? "bg-row-selected"
                          : "bg-surface-2 hover:bg-surface-3",
                      )}
                    >
                      {isFavoritesSet(set) ? (
                        <Star className="size-4 shrink-0 text-faint" />
                      ) : (
                        <Layers className="size-4 shrink-0 text-faint" />
                      )}
                      <Hint
                        content={
                          isFavoritesSet(set) ? t("modSets.favorites") : set.name
                        }
                        variant="text"
                        truncatedOnly
                      >
                        <span className="min-w-0 flex-1 truncate text-body">
                          {isFavoritesSet(set) ? t("modSets.favorites") : set.name}
                        </span>
                      </Hint>
                      <span className="shrink-0 text-xs whitespace-nowrap text-faint tabular-nums">
                        {t("modSets.items", { count: set.items.length })}
                      </span>
                    </button>
                    <Hint content={t("modSets.delete")}>
                      <Button
                        size="icon"
                        variant="ghost"
                        className="text-faint hover:bg-destructive/15 hover:text-destructive"
                        aria-label={t("modSets.delete")}
                        onClick={() => void remove(set.id)}
                      >
                        <Trash2 />
                      </Button>
                    </Hint>
                  </div>
                </RemovalItem>
              ))}
            </RemovalList>
          </div>
        )}

        {isResolving ? (
          <p className="flex items-center gap-2 text-body text-muted-foreground">
            <Loader2 className="size-4 shrink-0 animate-spin" />
            {t("port.checking", { target: targetLabel })}
          </p>
        ) : failed ? (
          <p className="flex items-center gap-2 text-body text-destructive">
            <CircleAlert className="size-4 shrink-0" />
            {t("port.checkFailed")}
          </p>
        ) : items ? (
          <PortPreview
            items={items}
            target={targetLabel}
            emptyText={t("modSets.emptySet")}
            groupsKey="modSets.groups"
          />
        ) : null}
      </DialogBody>

      <DialogFooter>
        <Button variant="outline" onClick={onClose}>
          {t("common.cancel")}
        </Button>
        <Button
          disabled={isResolving || toAdd.length === 0}
          onClick={() => {
            onAdd(toAdd);
            onClose();
          }}
        >
          <Plus />
          {t("modSets.add", { count: toAdd.length })}
        </Button>
      </DialogFooter>
    </>
  );
}

export function ModSetsDialog({
  mode,
  target,
  installed,
  onAdd,
  onClose,
}: {
  mode: ModSetsDialogMode;
  target: PortTarget | null;
  installed: ILocalProject[];
  onAdd: (projects: ILocalProject[]) => void;
  onClose: () => void;
}) {
  const [view, setView] = useState<ModSetsDialogMode>(mode);

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        framed={view.kind === "apply"}
        className="sm:max-w-lg"
      >
        {view.kind === "save" ? (
          <SaveSetView
            mods={view.mods}
            defaultName={view.defaultName}
            onClose={onClose}
          />
        ) : view.kind === "import" ? (
          <ImportCollectionView
            initialLink={view.link}
            onClose={onClose}
            onImported={(setId) =>
              target ? setView({ kind: "apply", selectedId: setId }) : onClose()
            }
          />
        ) : target ? (
          <ApplySetView
            target={target}
            installed={installed}
            initialSelectedId={view.selectedId}
            onAdd={onAdd}
            onClose={onClose}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
