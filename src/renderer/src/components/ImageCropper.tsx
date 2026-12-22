import {
  type DragEvent,
  type ReactNode,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";
import { useTranslation } from "react-i18next";
import {
  FlipHorizontal,
  FlipVertical,
  Loader2,
  Redo2,
  RotateCcw,
  RotateCw,
  Save,
  Undo2,
  ZoomIn,
  ZoomOut,
} from "@/components/icons";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { showFailureToast } from "@renderer/utilities/failures";
import { toast } from "@renderer/utilities/toast";
import { useLatestRef } from "@renderer/utilities/useLatestRef";
import { AngleSlider } from "./crop/AngleSlider";
import { CropPreviews, type CropPreviewSubject } from "./crop/CropPreviews";
import { CropStage } from "./crop/CropStage";
import { ScreenshotPicker } from "./crop/ScreenshotPicker";
import {
  type CropView,
  type Point,
  type Size,
  fitView,
  flipView,
  panView,
  rotateView,
  sameView,
  zoomView,
} from "./crop/cropGeometry";
import {
  type Gesture,
  type History,
  commit,
  continueGesture,
  groupStart,
  redo,
  startHistory,
  undo,
} from "./crop/cropHistory";
import { cropKeyAction } from "./crop/cropKeys";
import {
  CROP_BACKGROUNDS,
  type CropEdit,
  isBackgroundVisible,
  openEdit,
  renderCrop,
} from "./crop/cropPaint";
import { type CropPicture, loadPicture } from "./crop/cropPicture";
import { pickImageFile } from "./crop/cropSource";
import { useShownEdit } from "./crop/useShownEdit";
import { Hint } from "./Hint";
import { HelpHint } from "./layout/HelpHint";
import { SegmentedControl } from "./SegmentedControl";

const ZOOM_STEP = 1.1;

interface EditorState {
  history: History<CropEdit>;
  isAnimated: boolean;
}

type ViewChange = (view: CropView, picture: CropPicture) => CropView;

function sameEdit(first: CropEdit, second: CropEdit): boolean {
  return (
    first.picture === second.picture &&
    first.background === second.background &&
    first.isPixelated === second.isPixelated &&
    sameView(first.view, second.view)
  );
}

export function ImageCropper({
  title,
  image,
  size,
  onClose,
  changeImage,
  changeImageBlob,
  preview,
  instanceFolder,
}: {
  title: string;
  image: string;
  size: {
    width: number;
    height: number;
  };
  onClose: () => void;
  changeImage?: (url: string) => void;
  changeImageBlob?: (blob: Blob) => boolean | Promise<boolean>;
  preview?: CropPreviewSubject;
  instanceFolder?: string;
}) {
  const { t } = useTranslation();
  const tRef = useLatestRef(t);
  const output = useMemo<Size>(
    () => ({ width: size.width, height: size.height }),
    [size.width, size.height],
  );
  const pixelatedId = useId();
  const contentRef = useRef<HTMLDivElement>(null);
  const loadRef = useRef(0);
  const dragDepthRef = useRef(0);
  const gestureRef = useRef<Gesture | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [isOpening, setOpening] = useState(false);
  const [isDropping, setDropping] = useState(false);
  const [isUnreadable, setUnreadable] = useState(false);
  const [editor, setEditor] = useState<EditorState | null>(null);
  const edit = editor?.history.present ?? null;
  const shown = useShownEdit(edit, output, editor?.isAnimated ?? false);
  const isLocked = isSaving || isOpening || !edit;

  useEffect(() => {
    const load = ++loadRef.current;

    setEditor(null);
    setUnreadable(false);
    void (async () => {
      try {
        const picture = await loadPicture(image);
        if (load !== loadRef.current) return;
        if (!picture) {
          setUnreadable(true);
          return;
        }
        setEditor({
          history: startHistory(openEdit(picture)),
          isAnimated: false,
        });
      } catch (error) {
        if (load !== loadRef.current) return;
        setUnreadable(true);
        showFailureToast(tRef.current("imageCropper.loadFailed"), error);
      }
    })();

    return () => {
      loadRef.current += 1;
    };
  }, [image, tRef]);

  const openPicture = async (source: string | Blob) => {
    if (isSaving) return;
    const load = ++loadRef.current;
    const fail = (error: unknown) =>
      showFailureToast(t("imageCropper.loadFailed"), error, {
        fallbackDescription: t("imageCropper.cropFailedHint"),
      });

    setOpening(true);
    try {
      const picture = await loadPicture(source);
      if (load !== loadRef.current) return;
      if (!picture) {
        fail(new Error("unreadable_image"));
        return;
      }
      const opened = openEdit(picture);
      setUnreadable(false);
      setEditor((current) => ({
        history: current
          ? commit(current.history, opened)
          : startHistory(opened),
        isAnimated: false,
      }));
    } catch (error) {
      if (load === loadRef.current) fail(error);
    } finally {
      if (load === loadRef.current) setOpening(false);
    }
  };

  const change = (
    next: (edit: CropEdit) => CropEdit,
    options: {
      gesture?: string;
      isAnimated?: boolean;
      fromStart?: boolean;
    } = {},
  ) => {
    const { gesture, isAnimated = false, fromStart = false } = options;
    setEditor((current) => {
      if (!current) return current;
      const { history } = current;
      const base =
        fromStart && gesture ? groupStart(history, gesture) : history.present;
      const edited = next(base);
      if (sameEdit(edited, history.present)) return current;
      return {
        history: commit(history, edited, gesture ?? null),
        isAnimated,
      };
    });
  };

  const changeView = (
    next: ViewChange,
    options?: Parameters<typeof change>[1],
  ) =>
    change(
      (current) => ({ ...current, view: next(current.view, current.picture) }),
      options,
    );

  const gestureId = (kind: string) => {
    gestureRef.current = continueGesture(
      gestureRef.current,
      kind,
      performance.now(),
    );
    return gestureRef.current.id;
  };

  const pan = (shift: Point, gesture: string) =>
    changeView((view, picture) => panView(view, picture, output, shift), {
      gesture,
    });

  const zoom = (factor: number, at?: Point, gesture?: string) =>
    changeView((view, picture) => zoomView(view, picture, output, factor, at), {
      gesture,
      isAnimated: !gesture,
    });

  const turn = (degrees: number) =>
    changeView(
      (view, picture) =>
        rotateView(view, picture, output, view.angle + degrees),
      { isAnimated: true },
    );

  const step = (move: typeof undo) =>
    setEditor((current) =>
      current ? { history: move(current.history), isAnimated: true } : current,
    );

  const save = async () => {
    if (!edit || isLocked) return;

    setIsSaving(true);
    try {
      const canvas = renderCrop(edit, output);
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, "image/png"),
      );
      if (!blob) {
        showFailureToast(
          t("imageCropper.cropFailed"),
          new Error("empty_crop"),
          {
            fallbackDescription: t("imageCropper.cropFailedHint"),
          },
        );
        return;
      }

      if (changeImageBlob) {
        if (!(await changeImageBlob(blob))) return;
      } else {
        changeImage?.(URL.createObjectURL(blob));
      }

      onClose();
    } catch (error) {
      showFailureToast(t("imageCropper.cropFailed"), error);
    } finally {
      setIsSaving(false);
    }
  };

  const isOurs = (target: EventTarget | null) =>
    target === document.body ||
    (target instanceof Node && !!contentRef.current?.contains(target));

  const onKeyDown = useLatestRef((event: globalThis.KeyboardEvent) => {
    if (event.defaultPrevented || isLocked || !isOurs(event.target)) return;

    if (event.key === "Enter" && event.target instanceof HTMLCanvasElement) {
      event.preventDefault();
      void save();
      return;
    }

    const action = cropKeyAction(event, Math.min(output.width, output.height));
    if (!action) return;
    event.preventDefault();
    if (action.type === "pan") pan(action.shift, gestureId("arrows"));
    else if (action.type === "zoom") {
      zoom(action.factor, undefined, gestureId("keys"));
    } else step(action.type === "undo" ? undo : redo);
  });

  const onPaste = useLatestRef((event: ClipboardEvent) => {
    if (event.defaultPrevented || isSaving || !isOurs(event.target)) return;
    event.preventDefault();
    const file = pickImageFile(event.clipboardData?.files);
    if (file) void openPicture(file);
    else toast.warning(t("imageCropper.pasteEmpty"));
  });

  useEffect(() => {
    const handleKeyDown = (event: globalThis.KeyboardEvent) =>
      onKeyDown.current(event);
    const handlePaste = (event: ClipboardEvent) => onPaste.current(event);
    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("paste", handlePaste);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("paste", handlePaste);
    };
  }, [onKeyDown, onPaste]);

  const hasFiles = (event: DragEvent) =>
    !isSaving && event.dataTransfer.types.includes("Files");

  const endDrop = () => {
    dragDepthRef.current = 0;
    setDropping(false);
  };

  const control = (
    label: string,
    icon: ReactNode,
    action: () => void,
    isAvailable = true,
  ) => (
    <Hint content={label}>
      <Button
        type="button"
        size="icon-sm"
        variant="ghost"
        aria-label={label}
        disabled={isLocked || !isAvailable}
        onClick={action}
      >
        {icon}
      </Button>
    </Hint>
  );

  const isWhole = edit?.view.fit === "contain";
  const hasBackground = edit !== null && isBackgroundVisible(edit, output);

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !isSaving) onClose();
      }}
    >
      <DialogContent
        ref={contentRef}
        aria-describedby={undefined}
        showCloseButton={!isSaving}
        className="sm:max-w-3xl"
        data-file-drop-zone=""
        onDragEnter={(event) => {
          if (!hasFiles(event)) return;
          event.preventDefault();
          dragDepthRef.current += 1;
          setDropping(true);
        }}
        onDragOver={(event) => {
          event.preventDefault();
          event.dataTransfer.dropEffect = hasFiles(event) ? "copy" : "none";
        }}
        onDragLeave={() => {
          dragDepthRef.current -= 1;
          if (dragDepthRef.current <= 0) endDrop();
        }}
        onDrop={(event) => {
          event.preventDefault();
          endDrop();
          const file = hasFiles(event)
            ? pickImageFile(event.dataTransfer.files)
            : undefined;
          if (file) void openPicture(file);
        }}
      >
        <DialogHeader className="pr-8">
          <Hint content={title} variant="text" truncatedOnly>
            <DialogTitle className="min-w-0 truncate">{title}</DialogTitle>
          </Hint>
        </DialogHeader>

        <div className="grid grid-cols-[minmax(0,1fr)_16rem] gap-4">
          <div className="flex min-w-0 flex-col gap-2">
            <div className="relative h-80 overflow-hidden rounded-xl bg-background">
              {shown && (
                <CropStage
                  edit={shown}
                  output={output}
                  isLocked={isLocked}
                  label={title}
                  onPan={pan}
                  onZoom={(factor, at, gesture) =>
                    zoom(factor, at, gesture ?? gestureId("wheel"))
                  }
                />
              )}

              {isUnreadable && !edit && (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-1 bg-background p-6 text-center">
                  <p className="text-sm text-foreground">
                    {t("imageCropper.loadFailed")}
                  </p>
                  <p className="text-xs text-muted-foreground [overflow-wrap:anywhere]">
                    {image}
                  </p>
                </div>
              )}

              {(isOpening || (!edit && !isUnreadable)) && (
                <div
                  aria-busy
                  className="absolute inset-0 flex items-center justify-center bg-background p-6"
                >
                  <Skeleton
                    className="rounded-lg"
                    style={{
                      aspectRatio: `${size.width} / ${size.height}`,
                      maxWidth: "100%",
                      maxHeight: "100%",
                      height: "100%",
                    }}
                  />
                </div>
              )}

              {isDropping && (
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center rounded-xl bg-scrim ring-2 ring-primary ring-inset">
                  <p className="rounded-lg bg-surface-2 px-4 py-2 text-sm font-medium text-foreground">
                    {t("imageCropper.drop")}
                  </p>
                </div>
              )}
            </div>

            <div className="flex items-center gap-3">
              <div className="flex">
                {control(t("imageCropper.zoomOut"), <ZoomOut />, () =>
                  zoom(1 / ZOOM_STEP),
                )}
                {control(t("imageCropper.zoomIn"), <ZoomIn />, () =>
                  zoom(ZOOM_STEP),
                )}
              </div>
              <div className="flex">
                {control(t("imageCropper.rotateLeft"), <RotateCcw />, () =>
                  turn(-90),
                )}
                {control(t("imageCropper.rotateRight"), <RotateCw />, () =>
                  turn(90),
                )}
                {control(
                  t("imageCropper.flipHorizontal"),
                  <FlipHorizontal />,
                  () => changeView((view) => flipView(view, "x")),
                )}
                {control(t("imageCropper.flipVertical"), <FlipVertical />, () =>
                  changeView((view) => flipView(view, "y")),
                )}
              </div>
              <div className="flex">
                {control(
                  t("common.undo"),
                  <Undo2 />,
                  () => step(undo),
                  !!editor?.history.past.length,
                )}
                {control(
                  t("imageCropper.redo"),
                  <Redo2 />,
                  () => step(redo),
                  !!editor?.history.future.length,
                )}
              </div>
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="ml-auto"
                disabled={isLocked}
                onClick={() =>
                  changeView(
                    (view, picture) =>
                      fitView(view, picture, isWhole ? "cover" : "contain"),
                    { isAnimated: true },
                  )
                }
              >
                {isWhole ? t("imageCropper.fill") : t("imageCropper.fitWhole")}
              </Button>
            </div>

            <div className="flex h-8 items-center gap-3">
              <AngleSlider
                angle={edit?.view.angle ?? 0}
                disabled={isLocked}
                onChange={(angle, gesture) =>
                  changeView(
                    (view, picture) => rotateView(view, picture, output, angle),
                    { gesture, fromStart: true },
                  )
                }
              />
              <Button
                type="button"
                size="sm"
                variant="ghost"
                disabled={isLocked || sameEdit(edit, openEdit(edit.picture))}
                onClick={() =>
                  change(({ picture }) => openEdit(picture), {
                    isAnimated: true,
                  })
                }
              >
                {t("common.reset")}
              </Button>
            </div>
          </div>

          <div className="flex min-w-0 flex-col gap-4">
            {preview && (
              <section className="flex flex-col gap-1.5">
                <h3 className="flex items-center justify-between gap-2 text-xs font-medium text-muted-foreground">
                  {t("imageCropper.preview")}
                  <span className="font-normal text-faint tabular-nums">
                    {size.width}×{size.height}
                  </span>
                </h3>
                <CropPreviews edit={shown} output={output} subject={preview} />
              </section>
            )}

            <section className="flex flex-col gap-1.5">
              <h3 className="text-xs font-medium text-muted-foreground">
                {t("imageCropper.background.title")}
              </h3>
              <SegmentedControl
                stretch
                ariaLabel={t("imageCropper.background.title")}
                value={edit?.background ?? "none"}
                disabled={isLocked || !hasBackground}
                options={CROP_BACKGROUNDS.map((value) => ({
                  value,
                  label: t(`imageCropper.background.${value}`),
                  hint:
                    edit && !hasBackground
                      ? t("imageCropper.background.hidden")
                      : undefined,
                }))}
                onChange={(background) =>
                  change((current) => ({ ...current, background }))
                }
              />
            </section>

            <div className="flex items-center gap-1.5 text-sm">
              <label htmlFor={pixelatedId}>{t("imageCropper.pixelated")}</label>
              <HelpHint content={t("imageCropper.pixelatedHint")} />
              <Switch
                id={pixelatedId}
                className="ml-auto"
                checked={edit?.isPixelated ?? false}
                disabled={isLocked}
                onCheckedChange={(isPixelated) =>
                  change((current) => ({ ...current, isPixelated }))
                }
              />
            </div>
          </div>
        </div>

        <DialogFooter className="sm:items-center">
          <div className="flex items-center gap-1.5 sm:mr-auto">
            {instanceFolder && (
              <ScreenshotPicker
                folder={instanceFolder}
                disabled={isSaving}
                onPick={(path) => void openPicture(path)}
              />
            )}
            <span className="text-xs text-faint">
              {t("imageCropper.sourceHint")}
            </span>
          </div>
          <Button variant="outline" onClick={onClose} disabled={isSaving}>
            {t("common.cancel")}
          </Button>
          <Button onClick={() => void save()} disabled={isLocked}>
            {isSaving ? <Loader2 className="animate-spin" /> : <Save />}
            {t("common.save")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
