import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Eraser,
  FlipHorizontal,
  Loader2,
  PaintBucket,
  Paintbrush,
  Pipette,
  Redo2,
  RotateCcw,
  Undo2,
} from "@/components/icons";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { Hint } from "@renderer/components/Hint";
import { SegmentedControl } from "@renderer/components/SegmentedControl";
import { showFailureToast } from "@renderer/utilities/failures";
import {
  PaintHistory,
  hexToRgb,
  mainColors,
  rgbToHex,
  type Rgb,
} from "./engine/painting";
import { PaintTool, type PaintSettings } from "./engine/paintTool";
import { loadSkin } from "./engine/skinSource";
import type { SkinViewer } from "./engine/viewer";
import SkinCanvas, { type SkinCanvasUnavailable } from "./SkinCanvas";
import { StageNotice } from "./StageNotice";
import { StudioSection } from "./StudioParts";

const TOOLS = ["brush", "eraser", "fill", "picker"] as const;
const SIZES = [1, 2, 3, 4] as const;
const LAYERS = ["body", "outer"] as const;
const PALETTE_SIZE = 12;
const RECENT_COLORS = 4;
const BASIC_COLORS = [
  "#ffffff",
  "#9d9d97",
  "#474f52",
  "#1d1d21",
  "#b02e26",
  "#f9801d",
  "#fed83d",
  "#5e7c16",
  "#3ab3da",
  "#3c44aa",
  "#8932b8",
  "#835432",
];

type Tool = (typeof TOOLS)[number];
type Layer = (typeof LAYERS)[number];

const TOOL_ICONS = {
  brush: Paintbrush,
  eraser: Eraser,
  fill: PaintBucket,
  picker: Pipette,
} as const;

function encodePng(history: PaintHistory): Promise<Uint8Array<ArrayBuffer>> {
  const { image } = history.surface;
  const canvas = new OffscreenCanvas(image.width, image.height);
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Canvas is not available");
  context.putImageData(
    new ImageData(new Uint8ClampedArray(image.data), image.width, image.height),
    0,
    0,
  );

  return canvas
    .convertToBlob({ type: "image/png" })
    .then((blob) => blob.arrayBuffer())
    .then((buffer) => new Uint8Array(buffer));
}

function Swatch({
  color,
  isCurrent,
  className,
  onPick,
}: {
  color: string;
  isCurrent: boolean;
  className?: string;
  onPick: (color: string) => void;
}) {
  return (
    <button
      type="button"
      aria-label={color}
      aria-pressed={isCurrent}
      onClick={() => onPick(color)}
      style={{ backgroundColor: color }}
      className={cn(
        "rounded-lg ring-1 ring-foreground/10 transition-shadow outline-none ring-inset focus-visible:ring-2 focus-visible:ring-ring",
        isCurrent && "ring-2 ring-foreground",
        className,
      )}
    />
  );
}

function Swatches({
  colors,
  current,
  onPick,
}: {
  colors: string[];
  current: string;
  onPick: (color: string) => void;
}) {
  return (
    <div className="grid grid-cols-6 gap-1">
      {colors.map((color) => (
        <Swatch
          key={color}
          color={color}
          isCurrent={color === current}
          className="h-7"
          onPick={onPick}
        />
      ))}
    </div>
  );
}

export default function SkinPainter({
  skin,
  onSave,
  onClose,
}: {
  skin: { name: string; url: string; model: "classic" | "slim" };
  onSave: (
    bytes: Uint8Array<ArrayBuffer>,
    model: "classic" | "slim",
  ) => Promise<boolean>;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const [viewer, setViewer] = useState<SkinViewer | null>(null);
  const [history, setHistory] = useState<PaintHistory | null>(null);
  const [unavailable, setUnavailable] = useState<SkinCanvasUnavailable | null>(
    null,
  );
  const [, setRevision] = useState(0);
  const [tool, setTool] = useState<Tool>("brush");
  const [layer, setLayer] = useState<Layer>("body");
  const [size, setSize] = useState(1);
  const [mirrored, setMirrored] = useState(true);
  const [color, setColor] = useState("#3c44aa");
  const [recent, setRecent] = useState<string[]>([]);
  const [isSaving, setSaving] = useState(false);
  const [isLeaving, setLeaving] = useState(false);
  const toolRef = useRef<PaintTool | null>(null);

  useEffect(() => {
    let cancelled = false;
    loadSkin(skin.url)
      .then(({ skin: source }) => {
        if (!cancelled) setHistory(new PaintHistory(source, skin.model));
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        showFailureToast(t("skinStage.textureError_skin"), error);
        onClose();
      });

    return () => {
      cancelled = true;
    };
  }, [skin.url, skin.model, t, onClose]);

  const palette = useMemo(
    () => (history ? mainColors(history.surface, PALETTE_SIZE) : []),
    [history],
  );

  const settings = useMemo<PaintSettings>(
    () => ({
      mode: tool,
      color: hexToRgb(color) ?? [0, 0, 0],
      size,
      mirrored,
      outer: layer === "outer",
    }),
    [tool, color, size, mirrored, layer],
  );
  const settingsRef = useRef(settings);

  useEffect(() => {
    settingsRef.current = settings;
    toolRef.current?.apply(settings);
  }, [settings]);

  const refresh = useCallback(() => setRevision((value) => value + 1), []);

  useEffect(() => {
    if (!viewer || !history) return;

    const paint = new PaintTool({
      viewer,
      history,
      settings: settingsRef.current,
      onPick: (picked: Rgb) => {
        setColor(rgbToHex(picked));
        setTool("brush");
      },
      onStroke: () => {
        const { mode, color: used } = paint.settings;
        if (mode === "brush" || mode === "fill") {
          const hex = rgbToHex(used);
          setRecent((list) =>
            [hex, ...list.filter((other) => other !== hex)].slice(
              0,
              RECENT_COLORS,
            ),
          );
        }
        refresh();
      },
    });
    const { canvas } = viewer;
    const leave = () => paint.leave();
    toolRef.current = paint;
    viewer.tool = paint;
    canvas.style.cursor = "crosshair";
    canvas.addEventListener("pointerleave", leave);
    paint.redraw();

    return () => {
      canvas.removeEventListener("pointerleave", leave);
      canvas.style.cursor = "";
      toolRef.current = null;
      if (viewer.tool === paint) viewer.tool = null;
    };
  }, [viewer, history, refresh]);

  const travel = useCallback(
    (direction: "undo" | "redo") => {
      if (!history?.[direction]()) return;
      toolRef.current?.redraw();
      refresh();
    },
    [history, refresh],
  );

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || event.altKey) return;
      const isRedo =
        event.code === "KeyY" || (event.code === "KeyZ" && event.shiftKey);
      if (!isRedo && event.code !== "KeyZ") return;
      event.preventDefault();
      travel(isRedo ? "redo" : "undo");
    };
    window.addEventListener("keydown", onKey);

    return () => window.removeEventListener("keydown", onKey);
  }, [travel]);

  const isChanged = history?.changed ?? false;

  const save = async () => {
    if (!history || isSaving) return;
    setSaving(true);
    try {
      if (await onSave(await encodePng(history), skin.model)) onClose();
    } catch (error) {
      showFailureToast(t("skin3d.paint.saveFailed"), error);
    } finally {
      setSaving(false);
    }
  };

  const requestClose = () => {
    if (isSaving) return;
    if (isChanged) setLeaving(true);
    else onClose();
  };

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) requestClose();
      }}
    >
      <DialogContent className="flex max-h-[calc(100vh-48px)] flex-col gap-3 sm:max-w-4xl">
        <DialogHeader>
          <DialogTitle>{t("skin3d.paint.title")}</DialogTitle>
          <DialogDescription>{t("skin3d.paint.hint")}</DialogDescription>
        </DialogHeader>

        <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)_15rem] gap-3">
          <div className="flex min-h-0 min-w-0 flex-col overflow-hidden rounded-xl bg-surface-2">
            <div className="h-[min(56vh,430px)] min-h-0 flex-1 overflow-hidden">
              {unavailable ? (
                <StageNotice reason={unavailable} />
              ) : history ? (
                <SkinCanvas
                  model={skin.model}
                  outerLayer={layer === "outer" ? "volume" : "hidden"}
                  animation="none"
                  width={320}
                  height={280}
                  fillContainer
                  onReady={setViewer}
                  onUnavailable={setUnavailable}
                />
              ) : (
                <Skeleton className="size-full rounded-none" />
              )}
            </div>
            <div className="flex h-10 shrink-0 items-center justify-center gap-0.5">
              <Hint content={t("common.undo")}>
                <Button
                  size="icon-sm"
                  variant="ghost"
                  disabled={!history?.canUndo || isSaving}
                  aria-label={t("common.undo")}
                  onClick={() => travel("undo")}
                >
                  <Undo2 />
                </Button>
              </Hint>
              <Hint content={t("skin3d.paint.redo")}>
                <Button
                  size="icon-sm"
                  variant="ghost"
                  disabled={!history?.canRedo || isSaving}
                  aria-label={t("skin3d.paint.redo")}
                  onClick={() => travel("redo")}
                >
                  <Redo2 />
                </Button>
              </Hint>
              <Hint content={t("skinStage.resetCamera")}>
                <Button
                  size="icon-sm"
                  variant="ghost"
                  aria-label={t("skinStage.resetCamera")}
                  onClick={() => viewer?.resetCamera()}
                >
                  <RotateCcw />
                </Button>
              </Hint>
            </div>
          </div>

          <aside className="flex min-h-0 flex-col gap-4 overflow-y-auto pr-1">
            <StudioSection label={t("skin3d.paint.tool")}>
              <div className="flex gap-1">
                <SegmentedControl
                  value={tool}
                  ariaLabel={t("skin3d.paint.tool")}
                  iconOnly
                  stretch
                  className="min-w-0 flex-1"
                  options={TOOLS.map((value) => {
                    const Icon = TOOL_ICONS[value];

                    return {
                      value,
                      label: t(`skin3d.paint.tools.${value}`),
                      icon: <Icon className="size-4" />,
                      disabled: value === "eraser" && layer === "body",
                    };
                  })}
                  onChange={setTool}
                />
                <Hint content={t("skin3d.paint.mirror")}>
                  <Button
                    size="icon-sm"
                    variant="outline"
                    aria-pressed={mirrored}
                    aria-label={t("skin3d.paint.mirror")}
                    className={cn(mirrored && "bg-row-selected")}
                    onClick={() => setMirrored((value) => !value)}
                  >
                    <FlipHorizontal />
                  </Button>
                </Hint>
              </div>
            </StudioSection>

            <StudioSection label={t("skin3d.paint.size")}>
              <SegmentedControl
                value={String(size)}
                ariaLabel={t("skin3d.paint.size")}
                stretch
                disabled={tool === "fill" || tool === "picker"}
                options={SIZES.map((value) => ({
                  value: String(value),
                  label: String(value),
                }))}
                onChange={(value) => setSize(Number(value))}
              />
            </StudioSection>

            <StudioSection label={t("skin3d.paint.layer")}>
              <SegmentedControl
                value={layer}
                ariaLabel={t("skin3d.paint.layer")}
                stretch
                options={LAYERS.map((value) => ({
                  value,
                  label: t(`skin3d.paint.layers.${value}`),
                }))}
                onChange={(value) => {
                  setLayer(value);
                  if (value === "body" && tool === "eraser") setTool("brush");
                }}
              />
            </StudioSection>

            <StudioSection label={t("skin3d.paint.color")}>
              <div className="flex items-center gap-1">
                <label className="mr-auto flex items-center gap-2 text-sm tabular-nums">
                  <input
                    type="color"
                    value={color}
                    aria-label={t("skin3d.paint.color")}
                    onChange={(event) => setColor(event.target.value)}
                    className="size-8 shrink-0 cursor-pointer rounded-lg border-0 bg-transparent p-0 [&::-webkit-color-swatch]:rounded-[5px] [&::-webkit-color-swatch]:border-0 [&::-webkit-color-swatch-wrapper]:p-0"
                  />
                  {color}
                </label>
                {recent.map((used) => (
                  <Swatch
                    key={used}
                    color={used}
                    isCurrent={used === color}
                    className="size-6"
                    onPick={setColor}
                  />
                ))}
              </div>
            </StudioSection>

            <StudioSection label={t("skin3d.paint.skinColors")}>
              <Swatches colors={palette} current={color} onPick={setColor} />
            </StudioSection>

            <StudioSection label={t("skin3d.paint.basicColors")}>
              <Swatches
                colors={BASIC_COLORS}
                current={color}
                onPick={setColor}
              />
            </StudioSection>
          </aside>
        </div>

        <DialogFooter className="items-center">
          {isLeaving ? (
            <>
              <span className="mr-auto text-sm">
                {t("skin3d.paint.leaveQuestion")}
              </span>
              <Button variant="outline" onClick={() => setLeaving(false)}>
                {t("skin3d.paint.stay")}
              </Button>
              <Button variant="destructive" onClick={onClose}>
                {t("skin3d.paint.leave")}
              </Button>
            </>
          ) : (
            <>
              <Button
                variant="outline"
                disabled={isSaving}
                onClick={requestClose}
              >
                {t("common.cancel")}
              </Button>
              <Button
                disabled={!isChanged || isSaving || unavailable !== null}
                onClick={() => void save()}
              >
                {isSaving ? <Loader2 className="animate-spin" /> : null}
                {t("skin3d.paint.save")}
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
