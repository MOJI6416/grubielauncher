import {
  ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useTranslation } from "react-i18next";
import { useAtom } from "jotai";
import {
  Camera,
  Layers,
  Mountain,
  PersonStanding,
  RotateCcw,
  RotateCw,
  Shirt,
  SquareSplitHorizontal,
  Swords,
  TriangleAlert,
} from "@/components/icons";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Popover,
  PopoverAnchor,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import { Hint } from "@renderer/components/Hint";
import type { BackEquipment, OuterStyle } from "./engine/actor";
import { isBareOutfit } from "./engine/gear";
import { restShape, type PoseShape } from "./engine/poseShape";
import type { SkinViewer } from "./engine/viewer";
import { GearPicker } from "./GearPicker";
import { IDLE_MOTION, useMotionLook, type Motion } from "./motion";
import { MotionPopover } from "./MotionPicker";
import { PoseBar } from "./PoseBar";
import { SceneMenuItems } from "./SceneMenu";
import SkinCanvas, { type SkinCanvasUnavailable } from "./SkinCanvas";
import { OUTER_STYLES, outfitAtom, stageSettingsAtom } from "./stageSettings";
import type { StudioStart } from "./studioStart";
import type { ActorLook } from "./useActorLook";
import { useBackdrop, useGameAssets, useGear } from "./useGameAssets";
import { usePoseEditor } from "./usePoseEditor";

const PAIR_SPOTS = "-10,0;10,0";

export interface ComparedSkin {
  skinUrl: string;
  capeUrl?: string;
  model?: "classic" | "slim" | "auto";
}

export function SkinStage({
  skinUrl,
  capeUrl,
  model = "auto",
  nickname,
  className,
  badges,
  overlay,
  minHeight = 220,
  defaultAutoRotate = false,
  canCompare = false,
  compareWith = null,
  onPhoto,
}: {
  skinUrl?: string;
  capeUrl?: string;
  model?: "classic" | "slim" | "auto";
  nickname?: string;
  className?: string;
  badges?: ReactNode;
  overlay?: ReactNode;
  minHeight?: number;
  defaultAutoRotate?: boolean;
  canCompare?: boolean;
  compareWith?: ComparedSkin | null;
  onPhoto?: (start: StudioStart) => void;
}) {
  const { t } = useTranslation();
  const [viewer, setViewer] = useState<SkinViewer | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const [settings, changeSettings] = useAtom(stageSettingsAtom);
  const [outfit, setOutfit] = useAtom(outfitAtom);

  const [motion, setMotion] = useState<Motion>(IDLE_MOTION);
  const [isPosing, setPosing] = useState(false);
  const [mirrored, setMirrored] = useState(false);
  const [autoRotate, setAutoRotate] = useState(defaultAutoRotate);
  const [backEquipment, setBackEquipment] = useState<BackEquipment>("cape");
  const [showNameTag, setShowNameTag] = useState(false);
  const [isComparing, setComparing] = useState(false);
  const [wantsAssets, setWantsAssets] = useState(false);
  const [failedTexture, setFailedTexture] = useState<"skin" | "cape" | null>(
    null,
  );
  const [unavailable, setUnavailable] = useState<SkinCanvasUnavailable | null>(
    null,
  );

  const bare = isBareOutfit(outfit);
  const game = useGameAssets(wantsAssets || !bare || settings.scene !== "none");
  const gear = useGear(game.assets, outfit);
  const compared = isComparing ? compareWith : null;
  const backdrop = useBackdrop(
    game.assets,
    settings.scene,
    settings.time,
    compared ? PAIR_SPOTS : undefined,
  );
  const motionLook = useMotionLook(motion);

  useEffect(() => {
    setAutoRotate(defaultAutoRotate);
  }, [defaultAutoRotate]);

  useEffect(() => {
    setFailedTexture(null);
  }, [skinUrl, capeUrl]);

  const changeShape = useCallback(
    (shape: PoseShape) => setMotion({ kind: "own", shape }),
    [],
  );

  usePoseEditor({
    viewer,
    actor: viewer?.actor ?? null,
    shape: isPosing && motion.kind !== "clip" ? motion.shape : null,
    mirrored,
    onChange: changeShape,
  });

  const startPosing = () => {
    if (motion.kind === "clip") setMotion({ kind: "own", shape: restShape() });
    setAutoRotate(false);
    setPosing(true);
    viewer?.resetCamera();
  };

  const look: ActorLook = {
    ...motionLook,
    instantPose: isPosing,
    outerLayer: settings.outer,
    backEquipment,
    gear,
  };
  const companion = useMemo<ActorLook | null>(
    () =>
      compared && {
        ...compared,
        ...motionLook,
        instantPose: isPosing,
        outerLayer: settings.outer,
        backEquipment,
        gear,
      },
    [compared, motionLook, isPosing, settings.outer, backEquipment, gear],
  );

  return (
    <Popover onOpenChange={(open) => open && setWantsAssets(true)}>
      <PopoverAnchor asChild>
        <div
          ref={stageRef}
          className={cn(
            "flex min-h-0 flex-col overflow-hidden rounded-xl bg-surface-2",
            className,
          )}
        >
          <div className="relative min-h-0 flex-1 overflow-hidden">
            <SkinCanvas
              {...look}
              skinUrl={skinUrl}
              capeUrl={capeUrl}
              model={model}
              autoRotate={autoRotate}
              autoRotateSpeed={1.2}
              followPointer
              nameTag={showNameTag ? (nickname ?? null) : null}
              companion={companion}
              backdrop={backdrop}
              width={220}
              height={minHeight}
              fillContainer
              onReady={setViewer}
              onTextureError={setFailedTexture}
              onUnavailable={setUnavailable}
            />

            {badges && !isPosing ? (
              <div className="pointer-events-none absolute top-2 left-2 flex flex-wrap gap-1">
                {badges}
              </div>
            ) : null}

            {compared && !unavailable ? (
              <div className="pointer-events-none absolute inset-x-0 bottom-2 flex justify-around">
                {["before", "after"].map((side) => (
                  <span
                    key={side}
                    className="rounded-lg bg-surface-3 px-2 py-0.5 text-xs text-muted-foreground"
                  >
                    {t(`skin3d.compare.${side}`)}
                  </span>
                ))}
              </div>
            ) : null}

            {isPosing ? (
              <p className="pointer-events-none absolute inset-x-2 top-2 flex justify-center">
                <span className="rounded-lg bg-surface-3 px-2 py-0.5 text-center text-xs text-muted-foreground">
                  {t("skin3d.pose.hint")}
                </span>
              </p>
            ) : null}

            {!skinUrl ? (
              <span className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-1.5 text-muted-foreground">
                <Shirt className="size-6" />
                <span className="text-xs">{t("skinStage.noSkin")}</span>
              </span>
            ) : null}

            {failedTexture === "skin" && skinUrl ? (
              <span className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-1.5 px-3 text-center text-destructive">
                <TriangleAlert className="size-6" />
                <span className="text-xs">
                  {t("skinStage.textureError_skin")}
                </span>
              </span>
            ) : null}

            {failedTexture === "cape" && skinUrl ? (
              <span className="pointer-events-none absolute right-2 bottom-2 inline-flex items-center gap-1 rounded-lg bg-surface-3 px-2 py-0.5 text-xs font-medium text-destructive">
                <TriangleAlert className="size-3" />
                {t("skinStage.textureError_cape")}
              </span>
            ) : null}

            {overlay}
          </div>

          {unavailable ? (
            <div className="flex h-10 shrink-0 items-center justify-center px-3">
              <Hint
                content={t(`skinStage.unavailable.${unavailable}`)}
                variant="text"
                truncatedOnly
              >
                <span className="truncate text-xs text-muted-foreground">
                  {t(`skinStage.unavailable.${unavailable}`)}
                </span>
              </Hint>
            </div>
          ) : isPosing && motion.kind !== "clip" ? (
            <PoseBar
              shape={motion.shape}
              mirrored={mirrored}
              onMirroredChange={setMirrored}
              onChange={setMotion}
              onDone={() => setPosing(false)}
            />
          ) : (
            <div className="flex shrink-0 flex-wrap items-center justify-center gap-0.5 px-1.5 py-1">
              <MotionPopover
                motion={motion}
                look={{
                  skinUrl,
                  capeUrl,
                  model,
                  outer: settings.outer,
                  back: backEquipment,
                }}
                onChange={setMotion}
                onOwnPose={skinUrl ? startPosing : undefined}
                anchor={stageRef}
                side="left"
              >
                <Hint content={t("skin3d.motion.title")}>
                  <PopoverTrigger asChild>
                    <Button
                      size="icon-sm"
                      variant="ghost"
                      aria-label={t("skin3d.motion.title")}
                    >
                      <PersonStanding />
                    </Button>
                  </PopoverTrigger>
                </Hint>
              </MotionPopover>

              <DropdownMenu>
                <Hint content={t("skin3d.view")}>
                  <DropdownMenuTrigger asChild>
                    <Button
                      size="icon-sm"
                      variant="ghost"
                      aria-label={t("skin3d.view")}
                    >
                      <Layers />
                    </Button>
                  </DropdownMenuTrigger>
                </Hint>
                <DropdownMenuContent align="start">
                  <DropdownMenuLabel>
                    {t("skinStage.outerLayer")}
                  </DropdownMenuLabel>
                  <DropdownMenuRadioGroup
                    value={settings.outer}
                    onValueChange={(value) =>
                      changeSettings({ outer: value as OuterStyle })
                    }
                  >
                    {OUTER_STYLES.map((value) => (
                      <DropdownMenuRadioItem key={value} value={value}>
                        {t(`skin3d.outer.${value}`)}
                      </DropdownMenuRadioItem>
                    ))}
                  </DropdownMenuRadioGroup>
                  <DropdownMenuSeparator />
                  <DropdownMenuCheckboxItem
                    checked={backEquipment === "elytra"}
                    disabled={!capeUrl}
                    onCheckedChange={(checked) =>
                      setBackEquipment(checked ? "elytra" : "cape")
                    }
                  >
                    {t("skinStage.elytra")}
                  </DropdownMenuCheckboxItem>
                  {nickname ? (
                    <DropdownMenuCheckboxItem
                      checked={showNameTag}
                      onCheckedChange={setShowNameTag}
                    >
                      {t("skinStage.nameTag")}
                    </DropdownMenuCheckboxItem>
                  ) : null}
                </DropdownMenuContent>
              </DropdownMenu>

              <Hint content={t("skin3d.gear.title")}>
                <PopoverTrigger asChild>
                  <Button
                    size="icon-sm"
                    variant="ghost"
                    aria-label={t("skin3d.gear.title")}
                    className={cn(!bare && "bg-surface-3 text-foreground")}
                  >
                    <Swords />
                  </Button>
                </PopoverTrigger>
              </Hint>
              <PopoverContent align="end" side="left" className="w-72 p-3">
                <GearPicker state={game} outfit={outfit} onChange={setOutfit} />
              </PopoverContent>

              <DropdownMenu
                onOpenChange={(open) => open && setWantsAssets(true)}
              >
                <Hint content={t("skin3d.scene")}>
                  <DropdownMenuTrigger asChild>
                    <Button
                      size="icon-sm"
                      variant="ghost"
                      aria-label={t("skin3d.scene")}
                      className={cn(
                        settings.scene !== "none" &&
                          "bg-surface-3 text-foreground",
                      )}
                    >
                      <Mountain />
                    </Button>
                  </DropdownMenuTrigger>
                </Hint>
                <DropdownMenuContent align="center">
                  <SceneMenuItems
                    state={game}
                    scene={settings.scene}
                    time={settings.time}
                    onChange={changeSettings}
                  />
                </DropdownMenuContent>
              </DropdownMenu>

              {canCompare ? (
                <Hint content={t("skin3d.compare.title")}>
                  <Button
                    size="icon-sm"
                    variant="ghost"
                    disabled={!compareWith}
                    aria-pressed={isComparing}
                    aria-label={t("skin3d.compare.title")}
                    className={cn(compared && "bg-surface-3 text-foreground")}
                    onClick={() => setComparing((prev) => !prev)}
                  >
                    <SquareSplitHorizontal />
                  </Button>
                </Hint>
              ) : null}

              <Hint content={t("skinStage.autoRotate")}>
                <Button
                  size="icon-sm"
                  variant="ghost"
                  aria-pressed={autoRotate}
                  aria-label={t("skinStage.autoRotate")}
                  className={cn(autoRotate && "bg-surface-3 text-foreground")}
                  onClick={() => setAutoRotate((prev) => !prev)}
                >
                  <RotateCw />
                </Button>
              </Hint>

              {onPhoto ? (
                <Hint content={t("skin3d.photo.open")}>
                  <Button
                    size="icon-sm"
                    variant="ghost"
                    disabled={!skinUrl || failedTexture === "skin"}
                    aria-label={t("skin3d.photo.open")}
                    onClick={() => {
                      if (!skinUrl || !viewer) return;
                      onPhoto({
                        look: { skinUrl, capeUrl, model, backEquipment },
                        name: nickname ?? "",
                        motion,
                        yaw: viewer.camera.yaw - viewer.actor.placement.yaw,
                        pitch: viewer.camera.pitch,
                      });
                    }}
                  >
                    <Camera />
                  </Button>
                </Hint>
              ) : null}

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
          )}
        </div>
      </PopoverAnchor>
    </Popover>
  );
}
