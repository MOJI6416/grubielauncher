import {
  Loader2,
  RotateCcw,
  RotateCw,
  Save,
  ZoomIn,
  ZoomOut,
} from "@/components/icons";
import {
  type KeyboardEvent,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { showFailureToast } from "@renderer/utilities/failures";
import { useLatestRef } from "@renderer/utilities/useLatestRef";
import { CropStage } from "./crop/CropStage";
import {
  type CropView,
  type Point,
  type Size,
  initialView,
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
  startHistory,
} from "./crop/cropHistory";
import { cropKeyAction } from "./crop/cropKeys";
import { type CropEdit, renderCrop } from "./crop/cropPaint";
import { type CropPicture, loadPicture } from "./crop/cropPicture";
import { Hint } from "./Hint";

const ZOOM_STEP = 1.1;

interface EditorState {
  history: History<CropEdit>;
  isAnimated: boolean;
}

type ViewChange = (view: CropView, picture: CropPicture) => CropView;

export function ImageCropper({
  title,
  image,
  size,
  onClose,
  changeImage,
  changeImageBlob,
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
}) {
  const { t } = useTranslation();
  const tRef = useLatestRef(t);
  const output = useMemo<Size>(
    () => ({ width: size.width, height: size.height }),
    [size.width, size.height],
  );
  const [isSaving, setIsSaving] = useState(false);
  const [editor, setEditor] = useState<EditorState | null>(null);
  const [isUnreadable, setUnreadable] = useState(false);
  const gestureRef = useRef<Gesture | null>(null);
  const edit = editor?.history.present ?? null;

  useEffect(() => {
    let active = true;

    setEditor(null);
    setUnreadable(false);
    void (async () => {
      try {
        const picture = await loadPicture(image);
        if (!active) return;
        if (!picture) {
          setUnreadable(true);
          return;
        }
        setEditor({
          history: startHistory({ picture, view: initialView(picture) }),
          isAnimated: false,
        });
      } catch (error) {
        if (!active) return;
        setUnreadable(true);
        showFailureToast(tRef.current("imageCropper.loadFailed"), error);
      }
    })();

    return () => {
      active = false;
    };
  }, [image, tRef]);

  const changeView = (
    change: ViewChange,
    options: { gesture?: string; isAnimated?: boolean } = {},
  ) => {
    setEditor((current) => {
      if (!current) return current;
      const { present } = current.history;
      const view = change(present.view, present.picture);
      if (sameView(view, present.view)) return current;
      return {
        history: commit(
          current.history,
          { ...present, view },
          options.gesture ?? null,
        ),
        isAnimated: options.isAnimated ?? false,
      };
    });
  };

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

  const rotate = (degrees: number) =>
    changeView(
      (view, picture) =>
        rotateView(view, picture, output, view.angle + degrees),
      { isAnimated: true },
    );

  const reset = () =>
    changeView((_, picture) => initialView(picture), { isAnimated: true });

  const save = async () => {
    if (!edit || isSaving) return;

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

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const { target, currentTarget } = event;
    if (event.isDefaultPrevented() || isSaving || !edit) return;
    if (!(target instanceof Element) || !currentTarget.contains(target)) return;

    if (event.key === "Enter" && target instanceof HTMLCanvasElement) {
      event.preventDefault();
      void save();
      return;
    }

    const action = cropKeyAction(event, Math.min(output.width, output.height));
    if (action?.type === "pan") {
      event.preventDefault();
      pan(action.shift, gestureId("arrows"));
    } else if (action?.type === "zoom") {
      event.preventDefault();
      zoom(action.factor, undefined, gestureId("keys"));
    }
  };

  const control = (
    label: string,
    icon: React.ReactNode,
    action: () => void,
  ) => (
    <Hint content={label}>
      <Button
        type="button"
        size="icon-sm"
        variant="ghost"
        aria-label={label}
        disabled={isSaving || !edit}
        onClick={action}
      >
        {icon}
      </Button>
    </Hint>
  );

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !isSaving) onClose();
      }}
    >
      <DialogContent
        aria-describedby={undefined}
        showCloseButton={!isSaving}
        className="sm:max-w-md"
        onKeyDown={onKeyDown}
      >
        <DialogHeader className="pr-8">
          <Hint content={title} variant="text" truncatedOnly>
            <DialogTitle className="min-w-0 truncate">{title}</DialogTitle>
          </Hint>
        </DialogHeader>

        <div className="relative h-80 overflow-hidden rounded-xl bg-background">
          {edit && (
            <CropStage
              edit={edit}
              output={output}
              isAnimated={editor?.isAnimated ?? false}
              isLocked={isSaving}
              label={title}
              onPan={pan}
              onZoom={(factor, at, gesture) =>
                zoom(factor, at, gesture ?? gestureId("wheel"))
              }
            />
          )}

          {isUnreadable && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-1 bg-background p-6 text-center">
              <p className="text-sm text-foreground">
                {t("imageCropper.loadFailed")}
              </p>
              <p className="text-xs text-muted-foreground [overflow-wrap:anywhere]">
                {image}
              </p>
            </div>
          )}

          {!edit && !isUnreadable && (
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
        </div>

        <div className="flex items-center gap-1">
          {control(t("imageCropper.zoomIn"), <ZoomIn />, () => zoom(ZOOM_STEP))}
          {control(t("imageCropper.zoomOut"), <ZoomOut />, () =>
            zoom(1 / ZOOM_STEP),
          )}
          {control(t("imageCropper.rotateLeft"), <RotateCcw />, () =>
            rotate(-90),
          )}
          {control(t("imageCropper.rotateRight"), <RotateCw />, () =>
            rotate(90),
          )}

          <span className="ml-auto text-xs text-faint tabular-nums">
            {size.width}×{size.height}
          </span>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            disabled={
              isSaving ||
              !edit ||
              sameView(edit.view, initialView(edit.picture))
            }
            onClick={reset}
          >
            {t("common.reset")}
          </Button>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={isSaving}>
            {t("common.cancel")}
          </Button>
          <Button onClick={() => void save()} disabled={isSaving || !edit}>
            {isSaving ? <Loader2 className="animate-spin" /> : <Save />}
            {t("common.save")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
