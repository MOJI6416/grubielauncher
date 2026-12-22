import {
  ReactNode,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useReducedMotionPreference } from "@/lib/motionPreference";
import { LocalErrorBoundary } from "@renderer/components/LocalErrorBoundary";
import { CLIPS, isMove, type ClipName } from "./engine/clips";
import { clipExtent, poseExtent } from "./engine/extent";
import type { Vec3 } from "./engine/math";
import { LIMBS, type LimbName } from "./engine/rig";
import { SkinViewer, type Backdrop } from "./engine/viewer";
import { FlatSkin } from "./FlatSkin";
import { StageActor } from "./StageActor";
import { stageExtents, stageZoom } from "./stageCamera";
import { useActorLook, type ActorLook } from "./useActorLook";

export type SkinAnimation = ClipName;

export const SKIN_ANIMATIONS: SkinAnimation[] = [...CLIPS];

export type SkinCanvasUnavailable = "webgl" | "error";

const HEAD_ONLY: readonly LimbName[] = ["head"];
const HEAD_CENTER: Vec3 = [0, 12, 0];
const FIGURE_CENTER: Vec3 = [0, 0, 0];
const HEAD_ZOOM = 2.6;
const HELD_ITEM_ROOM = 5;
const COMPANION_OFFSET = 10;
const ANY_POSE = { halfWidth: 15, halfHeight: 20 };

let webglFailed = false;

function rememberWebglFailure() {
  webglFailed = true;
}

export interface SkinCanvasProps extends ActorLook {
  className?: string;
  width: number;
  height: number;
  fillContainer?: boolean;
  autoRotate?: boolean;
  autoRotateSpeed?: number;
  facing?: number;
  interactive?: boolean;
  followPointer?: boolean;
  paused?: boolean;
  companion?: ActorLook | null;
  offset?: number;
  spread?: number;
  backdrop?: Partial<Backdrop> | null;
  headOnly?: boolean;
  onReady?: (viewer: SkinViewer) => void;
  onSkinShown?: () => void;
  onTextureError?: (kind: "skin" | "cape") => void;
  fallback?: ReactNode;
  onUnavailable?: (reason: SkinCanvasUnavailable) => void;
}

export default function SkinCanvas(props: SkinCanvasProps) {
  const [failed, setFailed] = useState<SkinCanvasUnavailable | null>(() =>
    webglFailed ? "webgl" : null,
  );
  const onUnavailableRef = useRef(props.onUnavailable);

  useEffect(() => {
    onUnavailableRef.current = props.onUnavailable;
  });

  useEffect(() => {
    if (failed) onUnavailableRef.current?.(failed);
  }, [failed]);

  const flat =
    props.fallback !== undefined ? (
      props.fallback
    ) : (
      <FlatSkin
        skinUrl={props.skinUrl}
        model={props.model}
        showOuterLayer={props.outerLayer !== "hidden"}
        minHeight={props.fillContainer ? props.height : undefined}
        width={props.fillContainer ? undefined : props.width}
        height={props.fillContainer ? undefined : props.height}
        onTextureError={props.onTextureError}
      />
    );

  if (failed) return flat;

  return (
    <LocalErrorBoundary fallback={flat} onError={() => setFailed("error")}>
      <SkinCanvasView
        {...props}
        onWebglFailure={() => {
          rememberWebglFailure();
          setFailed("webgl");
        }}
      />
    </LocalErrorBoundary>
  );
}

function SkinCanvasView({
  className,
  width,
  height,
  fillContainer = false,
  autoRotate = false,
  autoRotateSpeed = 1,
  facing = 0,
  interactive = true,
  followPointer = false,
  paused = false,
  companion = null,
  offset = companion ? COMPANION_OFFSET : 0,
  spread = Math.abs(offset),
  backdrop = null,
  headOnly = false,
  onReady,
  onSkinShown,
  onTextureError,
  onWebglFailure,
  ...look
}: SkinCanvasProps & { onWebglFailure: () => void }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const [viewer, setViewer] = useState<SkinViewer | null>(null);
  const onReadyRef = useRef(onReady);
  const onWebglFailureRef = useRef(onWebglFailure);
  const reducedMotion = useReducedMotionPreference();

  const [measured, setMeasured] = useState<{
    width: number;
    height: number;
  } | null>(null);

  useLayoutEffect(() => {
    onReadyRef.current = onReady;
    onWebglFailureRef.current = onWebglFailure;
  });

  useLayoutEffect(() => {
    if (!fillContainer) return;
    const wrapper = wrapperRef.current;
    if (!wrapper) return;

    const measure = (boxWidth: number, boxHeight: number) => {
      const nextWidth = Math.max(1, Math.floor(boxWidth));
      const nextHeight = Math.max(1, Math.floor(boxHeight));

      setMeasured((prev) =>
        prev && prev.width === nextWidth && prev.height === nextHeight
          ? prev
          : { width: nextWidth, height: nextHeight },
      );
    };
    const observer = new ResizeObserver((entries) => {
      const box = entries[0]?.contentRect;
      if (box) measure(box.width, box.height);
    });

    measure(wrapper.clientWidth, wrapper.clientHeight);
    observer.observe(wrapper);
    return () => observer.disconnect();
  }, [fillContainer]);

  const viewWidth = measured?.width ?? width;
  const viewHeight = measured?.height ?? height;

  useLayoutEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    let opened: SkinViewer;
    try {
      opened = new SkinViewer({
        canvas,
        onUnavailable: () => onWebglFailureRef.current(),
      });
    } catch {
      onWebglFailureRef.current();
      return;
    }

    setViewer(opened);
    onReadyRef.current?.(opened);

    return () => {
      setViewer(null);
      opened.dispose();
    };
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!viewer || !canvas) return;

    let onScreen = true;
    const sync = () => viewer.setPaused(document.hidden || paused || !onScreen);
    const intersection = new IntersectionObserver((entries) => {
      onScreen = entries.some((entry) => entry.isIntersecting);
      sync();
    });

    document.addEventListener("visibilitychange", sync);
    intersection.observe(canvas);
    sync();

    return () => {
      intersection.disconnect();
      document.removeEventListener("visibilitychange", sync);
    };
  }, [viewer, paused]);

  useActorLook(viewer, viewer?.actor ?? null, look, {
    onTextureError,
    onSkinShown,
  });

  useEffect(() => {
    viewer?.setBackdrop(backdrop);
  }, [viewer, backdrop]);

  useEffect(() => {
    if (!viewer) return;
    viewer.actor.setLimbs(headOnly ? HEAD_ONLY : LIMBS);
    viewer.setCenter(headOnly ? HEAD_CENTER : FIGURE_CENTER);
  }, [viewer, headOnly]);

  useEffect(() => {
    viewer?.placeActor(viewer.actor, offset);
  }, [viewer, offset]);

  useEffect(() => {
    if (!viewer) return;
    viewer.turnSpeed = autoRotate ? autoRotateSpeed : 0;
    viewer.invalidate();
  }, [viewer, autoRotate, autoRotateSpeed]);

  const isPair = companion !== null;
  useEffect(() => {
    viewer?.setTurntable(isPair);
  }, [viewer, isPair]);

  useEffect(() => {
    if (!viewer) return;
    viewer.interactive = interactive;
  }, [viewer, interactive]);

  useEffect(() => {
    viewer?.setFacing(facing);
  }, [viewer, facing]);

  useEffect(() => {
    viewer?.setFollowPointer(followPointer && !reducedMotion);
  }, [viewer, followPointer, reducedMotion]);

  useLayoutEffect(() => {
    viewer?.setSize(viewWidth, viewHeight);
  }, [viewer, viewWidth, viewHeight]);

  const pose = look.pose ?? null;
  const clip = look.animation ?? "none";
  const heldRoom =
    look.gear?.load.right || look.gear?.load.left ? HELD_ITEM_ROOM : 0;
  const poseSize = useMemo(() => {
    if (pose) return poseExtent(pose);
    if (!isMove(clip)) return null;
    const { halfWidth, halfHeight, headTop } = clipExtent(clip);

    return {
      halfWidth: halfWidth + heldRoom,
      halfHeight: halfHeight + heldRoom,
      headTop,
    };
  }, [pose, clip, heldRoom]);
  const fit = {
    width: viewWidth,
    height: viewHeight,
    hasNameTag: Boolean(look.nameTag),
    hasElytra: Boolean(look.capeUrl) && look.backEquipment === "elytra",
    raisesArm: look.animation === "wave",
    dances: look.animation === "dance",
    gearHalfWidth: look.gear?.halfWidth,
    pose: look.instantPose ? ANY_POSE : poseSize,
    spread,
  };
  const zoom = headOnly ? HEAD_ZOOM : stageZoom(fit);
  const { halfHeight } = stageExtents(fit);

  useEffect(() => {
    viewer?.setZoom(zoom, halfHeight);
  }, [viewer, zoom, halfHeight]);

  const canvasElement = (
    <>
      <canvas className={className} ref={canvasRef} />
      {viewer && companion ? (
        <StageActor viewer={viewer} look={companion} x={-offset} />
      ) : null}
    </>
  );

  if (!fillContainer) return canvasElement;

  return (
    <div
      ref={wrapperRef}
      className="flex h-full min-h-0 w-full min-w-0"
      style={{ minHeight: height }}
    >
      {canvasElement}
    </div>
  );
}
