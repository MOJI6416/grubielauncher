import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useAtom, useAtomValue } from "jotai";
import {
  ArrowLeft,
  ChevronDown,
  Copy,
  Hand,
  Loader2,
  RotateCcw,
  Send,
  Swords,
  UserPlus,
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
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Progress } from "@/components/ui/progress";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";
import { Hint } from "@renderer/components/Hint";
import { SegmentedControl } from "@renderer/components/SegmentedControl";
import { MAX_CHAT_IMAGE_BYTES } from "@renderer/features/friends/chatAttachments";
import {
  handOffToChat,
  type ChatTarget,
} from "@renderer/features/friends/chatHandoff";
import { RecipientPicker } from "@renderer/features/screenshots/RecipientPicker";
import { friendsAtom, pathsAtom } from "@renderer/stores/atoms";
import { showFailureToast } from "@renderer/utilities/failures";
import { ignoreFailure } from "@renderer/utilities/ignoreFailure";
import { playSound } from "@renderer/utilities/sound";
import { toast } from "@renderer/utilities/toast";
import type { Actor } from "./engine/actor";
import { EMPTY_OUTFIT, isBareOutfit } from "./engine/gear";
import type { Vec3 } from "./engine/math";
import { hexToRgb } from "./engine/painting";
import { takeLoop, takePhoto } from "./engine/photo";
import { restShape, type PoseShape } from "./engine/poseShape";
import { loadSkin } from "./engine/skinSource";
import type { SkinViewer } from "./engine/viewer";
import { GearPicker } from "./GearPicker";
import { MotionPopover } from "./MotionPicker";
import { loadPlayerSkin } from "./playerSkin";
import { PoseBar } from "./PoseBar";
import { SceneMenuItems } from "./SceneMenu";
import SkinCanvas, { type SkinCanvasUnavailable } from "./SkinCanvas";
import { StageNotice } from "./StageNotice";
import { photoFileName } from "./skinLibrary";
import {
  outfitAtom,
  stageSettingsAtom,
  type SceneChoice,
} from "./stageSettings";
import {
  FriendChoice,
  MotionLabel,
  PersonChip,
  StudioGuest,
  StudioSection,
  usePersonLook,
  type Person,
  type PersonView,
  type StudioFriend,
} from "./StudioParts";
import {
  CLIP_SIZES,
  MAX_PEOPLE,
  PHOTO_FORMATS,
  PHOTO_SIZES,
  fitBox,
  groupPlaces,
  groupSpread,
  groupTagWidth,
  photoSize,
  type PhotoFormat,
} from "./studioPeople";
import type { StudioStart } from "./studioStart";
import { useBackdrop, useGameAssets } from "./useGameAssets";
import { usePoseEditor } from "./usePoseEditor";

const api = window.api;

const SELF = "self";
const FRAMES_PER_SECOND = 25;
const DEFAULT_COLOR = "#7fb2f0";
const BACKGROUNDS = ["none", "color", "scene"] as const;
const SHOT_KINDS = ["photo", "clip"] as const;

type Background = (typeof BACKGROUNDS)[number];
type ShotKind = (typeof SHOT_KINDS)[number];
type Busy = "save" | "copy" | "send" | null;

export default function PhotoStudio({
  start,
  onClose,
}: {
  start: StudioStart;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const paths = useAtomValue(pathsAtom);
  const friends = useAtomValue(friendsAtom);
  const startOutfit = useAtomValue(outfitAtom);
  const [settings, changeSettings] = useAtom(stageSettingsAtom);

  const [people, setPeople] = useState<Person[]>(() => [
    {
      key: SELF,
      name: start.name,
      look: start.look,
      motion: start.motion,
      outfit: startOutfit,
    },
  ]);
  const [selectedKey, setSelectedKey] = useState(SELF);
  const [viewer, setViewer] = useState<SkinViewer | null>(null);
  const [actors, setActors] = useState<Record<string, Actor>>({});
  const [isPosing, setPosing] = useState(false);
  const [mirrored, setMirrored] = useState(false);
  const [isFriendsOpen, setFriendsOpen] = useState(false);
  const [loadingFriend, setLoadingFriend] = useState<string | null>(null);

  const [background, setBackground] = useState<Background>(
    settings.scene === "none" ? "none" : "scene",
  );
  const [color, setColor] = useState(DEFAULT_COLOR);
  const [kind, setKind] = useState<ShotKind>("photo");
  const [format, setFormat] = useState<PhotoFormat>("square");
  const [photoEdge, setPhotoEdge] = useState<number>(PHOTO_SIZES[1]);
  const [clipEdge, setClipEdge] = useState<number>(CLIP_SIZES[0]);
  const [turning, setTurning] = useState(true);
  const [named, setNamed] = useState(false);

  const [isSending, setSending] = useState(false);
  const [recipient, setRecipient] = useState<ChatTarget | null>(null);
  const [busy, setBusy] = useState<Busy>(null);
  const [progress, setProgress] = useState(0);
  const [unavailable, setUnavailable] = useState<SkinCanvasUnavailable | null>(
    null,
  );

  const [stage, setStage] = useState<HTMLDivElement | null>(null);
  const motionRowRef = useRef<HTMLDivElement | null>(null);
  const [box, setBox] = useState({ width: 0, height: 0 });

  const chosenScene = settings.scene === "none" ? "grass" : settings.scene;
  const scene: SceneChoice = background === "scene" ? chosenScene : "none";
  const game = useGameAssets(true);
  const count = people.length;
  const places = useMemo(() => groupPlaces(count), [count]);
  const spots = useMemo(
    () => places.map(({ x, z }) => `${x},${z}`).join(";"),
    [places],
  );
  const sceneBackdrop = useBackdrop(game.assets, scene, settings.time, spots);
  const colorBackdrop = useMemo(() => {
    const rgb = background === "color" ? hexToRgb(color) : null;

    return rgb && { background: rgb.map((part) => part / 255) as Vec3 };
  }, [background, color]);

  const isTransparent =
    background === "none" ||
    (background === "scene" && game.status === "missing");

  const [self, ...guests] = people;
  const selected = people.find((person) => person.key === selectedKey) ?? self;
  const viewOf = (person: Person): PersonView => ({
    outer: settings.outer,
    named,
    tagWidth: groupTagWidth(count),
    isPosing: isPosing && person.key === selected.key,
  });
  const selfLook = usePersonLook(self, game, viewOf(self));

  useEffect(() => {
    if (!stage) return;
    const observer = new ResizeObserver(([entry]) => {
      setBox({
        width: Math.floor(entry.contentRect.width),
        height: Math.floor(entry.contentRect.height),
      });
    });
    observer.observe(stage);

    return () => observer.disconnect();
  }, [stage]);

  const handleReady = useCallback(
    (opened: SkinViewer) => {
      opened.camera.yaw = start.yaw;
      opened.camera.pitch = start.pitch;
      setViewer(opened);
    },
    [start.yaw, start.pitch],
  );

  useEffect(() => {
    viewer?.placeActor(viewer.actor, places[0].x, places[0].z);
  }, [viewer, places]);

  const reportActor = useCallback((key: string, actor: Actor | null) => {
    setActors((known) => {
      const next = { ...known };
      if (actor) next[key] = actor;
      else delete next[key];

      return next;
    });
  }, []);

  const editedKey = selected.key;
  const change = useCallback(
    (patch: Partial<Person>) =>
      setPeople((list) =>
        list.map((person) =>
          person.key === editedKey ? { ...person, ...patch } : person,
        ),
      ),
    [editedKey],
  );
  const changeShape = useCallback(
    (shape: PoseShape) => change({ motion: { kind: "own", shape } }),
    [change],
  );
  const editedShape =
    isPosing && selected.motion.kind !== "clip" ? selected.motion.shape : null;

  usePoseEditor({
    viewer,
    actor:
      editedKey === SELF
        ? (viewer?.actor ?? null)
        : (actors[editedKey] ?? null),
    shape: editedShape,
    mirrored,
    onChange: changeShape,
  });

  const startPosing = () => {
    if (selected.motion.kind === "clip") changeShape(restShape());
    setPosing(true);
  };

  const addFriend = async (friend: StudioFriend) => {
    const { _id: key, nickname } = friend.user;
    const reportMissing = (error: unknown) =>
      showFailureToast(t("skinView.error"), error, {
        channels: ["skins:"],
        subject: nickname,
      });
    setLoadingFriend(key);
    try {
      const skin = await loadPlayerSkin(friend.user);
      if (!skin) {
        reportMissing(null);
        return;
      }
      await loadSkin(skin.skin);

      const guest: Person = {
        key,
        name: nickname,
        look: {
          skinUrl: skin.skin,
          capeUrl: skin.cape,
          backEquipment: "cape",
        },
        motion: { kind: "clip", clip: "idle" },
        outfit: EMPTY_OUTFIT,
      };
      setPeople((list) =>
        list.length >= MAX_PEOPLE || list.some((person) => person.key === key)
          ? list
          : [...list, guest],
      );
      setPosing(false);
      setSelectedKey(key);
      setFriendsOpen(false);
    } catch (error) {
      reportMissing(error);
    } finally {
      setLoadingFriend(null);
    }
  };

  const removePerson = (key: string) => {
    setPeople((list) => list.filter((person) => person.key !== key));
    if (editedKey !== key) return;
    setPosing(false);
    setSelectedKey(SELF);
  };

  const shoot = async (longEdge?: number): Promise<Uint8Array<ArrayBuffer>> => {
    if (!viewer) throw new Error("The studio is not ready");
    for (const actor of viewer.actors) actor.setMarks([]);

    if (kind === "photo") {
      const { width, height } = photoSize(format, longEdge ?? photoEdge);

      return await takePhoto(viewer, width, height);
    }

    const bytes = await takeLoop(viewer, {
      ...photoSize(format, longEdge ?? clipEdge),
      turning,
      transparent: isTransparent,
      framesPerSecond: FRAMES_PER_SECOND,
      onProgress: setProgress,
      isCancelled: () => viewer.isDisposed,
    });
    if (!bytes) throw new Error("The recording was cancelled");

    return bytes;
  };

  const run = async (
    action: Exclude<Busy, null>,
    errorTitle: string,
    work: () => Promise<void>,
  ) => {
    if (busy) return;
    setPosing(false);
    setProgress(0);
    setBusy(action);
    try {
      await work();
    } catch (error) {
      showFailureToast(errorTitle, error, { channels: ["fs:writeFile"] });
    } finally {
      setBusy(null);
    }
  };

  const fileName = () =>
    photoFileName(
      people.map((person) => person.name),
      new Date(),
      kind === "photo" ? "png" : "gif",
    );

  const save = () =>
    run("save", t("skin3d.photo.saveFailed"), async () => {
      const bytes = await shoot();
      const folder = api.path.join(paths.launcher, "skins", "photos");
      await api.fs.ensure(folder);
      const name = fileName();
      const target = api.path.join(folder, name);
      if (!(await api.fs.writeFile(target, bytes))) {
        throw new Error("fs:writeFile returned false");
      }

      toast.success(t("skin3d.photo.saved"), {
        subject: name,
        sound: "shutter",
        action: {
          label: t("versions.screenshots.showInFolder"),
          onClick: () =>
            void api.shell.showItemInFolder(target).catch(ignoreFailure),
        },
      });
    });

  const copy = () =>
    run("copy", t("common.copyFailed"), async () => {
      if (!(await api.clipboard.writeImageData(await shoot()))) {
        throw new Error("clipboard:writeImageData returned false");
      }
      toast.success(t("common.copied"), { sound: "shutter" });
    });

  const send = () =>
    run("send", t("skin3d.photo.sendFailed"), async () => {
      if (!recipient) return;
      let bytes = await shoot();
      if (bytes.length > MAX_CHAT_IMAGE_BYTES) {
        bytes = await shoot(kind === "photo" ? PHOTO_SIZES[0] : CLIP_SIZES[0]);
      }
      const file = new File([bytes], fileName(), {
        type: kind === "photo" ? "image/png" : "image/gif",
      });
      playSound("shutter");
      onClose();
      handOffToChat(recipient, [file]);
    });

  const available = friends.filter(
    (friend) => !people.some((person) => person.key === friend.user._id),
  );
  const shown = fitBox(format, box.width, box.height);
  const edges = kind === "photo" ? PHOTO_SIZES : CLIP_SIZES;
  const edge = kind === "photo" ? photoEdge : clipEdge;
  const output = photoSize(format, edge);
  const isBusy = busy !== null;
  const isReady = Boolean(viewer) && !unavailable;

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !isBusy) onClose();
      }}
    >
      <DialogContent className="flex max-h-[calc(100vh-48px)] flex-col gap-3 sm:max-w-5xl">
        <DialogHeader>
          <DialogTitle>{t("skin3d.photo.title")}</DialogTitle>
          <DialogDescription>{t("skin3d.photo.description")}</DialogDescription>
        </DialogHeader>

        <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)_17rem] gap-3">
          <div className="flex min-h-0 min-w-0 flex-col overflow-hidden rounded-xl bg-surface-2">
            <div
              ref={setStage}
              className="flex h-[min(58vh,460px)] min-h-0 flex-1 items-center justify-center overflow-hidden"
            >
              {unavailable ? (
                <StageNotice reason={unavailable} />
              ) : box.width > 0 ? (
                <div
                  className={cn(
                    "overflow-hidden bg-surface-3",
                    isBusy && "pointer-events-none",
                  )}
                  style={shown}
                >
                  <SkinCanvas
                    {...selfLook}
                    width={shown.width}
                    height={shown.height}
                    offset={places[0].x}
                    spread={groupSpread(count)}
                    backdrop={
                      background === "scene" ? sceneBackdrop : colorBackdrop
                    }
                    onReady={handleReady}
                    onUnavailable={setUnavailable}
                  />
                  {viewer
                    ? guests.map((person, index) => (
                        <StudioGuest
                          key={person.key}
                          viewer={viewer}
                          person={person}
                          game={game}
                          view={viewOf(person)}
                          x={places[index + 1].x}
                          z={places[index + 1].z}
                          onActor={reportActor}
                        />
                      ))
                    : null}
                </div>
              ) : null}
            </div>

            {editedShape ? (
              <PoseBar
                shape={editedShape}
                mirrored={mirrored}
                onMirroredChange={setMirrored}
                onChange={(motion) => change({ motion })}
                onDone={() => setPosing(false)}
              />
            ) : (
              <div className="flex h-10 shrink-0 items-center gap-1 px-2">
                {isBusy && kind === "clip" ? (
                  <Progress value={progress * 100} className="mx-2 flex-1" />
                ) : (
                  <span className="min-w-0 flex-1 truncate px-1 text-xs text-muted-foreground tabular-nums">
                    {output.width}×{output.height}
                    {isTransparent ? ` · ${t("skin3d.photo.transparent")}` : ""}
                  </span>
                )}
                {kind === "photo" ? (
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={!isReady || isBusy}
                    onClick={() => void copy()}
                  >
                    {busy === "copy" ? (
                      <Loader2 className="animate-spin" />
                    ) : (
                      <Copy />
                    )}
                    {t("common.copy")}
                  </Button>
                ) : null}
                <Hint content={t("skinStage.resetCamera")}>
                  <Button
                    size="icon-sm"
                    variant="ghost"
                    disabled={!isReady || isBusy}
                    aria-label={t("skinStage.resetCamera")}
                    onClick={() => viewer?.resetCamera()}
                  >
                    <RotateCcw />
                  </Button>
                </Hint>
              </div>
            )}
          </div>

          {isSending ? (
            <aside className="flex min-h-0 flex-col gap-2">
              <p className="shrink-0 text-sm font-semibold">
                {t("screenshots.send.to")}
              </p>
              <RecipientPicker value={recipient} onChange={setRecipient} />
            </aside>
          ) : (
            <aside className="flex min-h-0 flex-col gap-4 overflow-y-auto pr-1">
              <StudioSection label={t("skin3d.photo.people")}>
                <div className="flex flex-wrap gap-1">
                  {people.map((person) => (
                    <PersonChip
                      key={person.key}
                      person={person}
                      isSelected={person.key === editedKey}
                      disabled={isBusy}
                      onSelect={() => {
                        setPosing(false);
                        setSelectedKey(person.key);
                      }}
                      onRemove={
                        person.key === SELF
                          ? undefined
                          : () => removePerson(person.key)
                      }
                    />
                  ))}
                  {count < MAX_PEOPLE ? (
                    <Popover open={isFriendsOpen} onOpenChange={setFriendsOpen}>
                      <PopoverTrigger asChild>
                        <Button size="sm" variant="outline" disabled={isBusy}>
                          <UserPlus />
                          {t("skin3d.photo.addFriend")}
                        </Button>
                      </PopoverTrigger>
                      <PopoverContent
                        align="end"
                        className="max-h-72 w-60 p-1.5"
                      >
                        <FriendChoice
                          friends={available}
                          loadingKey={loadingFriend}
                          onPick={(friend) => void addFriend(friend)}
                        />
                      </PopoverContent>
                    </Popover>
                  ) : null}
                </div>

                <div ref={motionRowRef} className="flex gap-1">
                  <MotionPopover
                    motion={selected.motion}
                    look={{
                      skinUrl: selected.look.skinUrl,
                      capeUrl: selected.look.capeUrl,
                      model: selected.look.model,
                      outer: settings.outer,
                      back: selected.look.backEquipment,
                    }}
                    onChange={(motion) => {
                      setPosing(false);
                      change({ motion });
                    }}
                    anchor={motionRowRef}
                    side="bottom"
                    modal
                  >
                    <PopoverTrigger asChild>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={isBusy}
                        aria-label={t("skin3d.motion.title")}
                        className="min-w-0 flex-1 justify-between"
                      >
                        <MotionLabel motion={selected.motion} />
                        <ChevronDown />
                      </Button>
                    </PopoverTrigger>
                  </MotionPopover>

                  <Hint content={t("skin3d.motion.own")}>
                    <Button
                      size="icon-sm"
                      variant="outline"
                      disabled={!isReady || isBusy}
                      aria-label={t("skin3d.motion.own")}
                      onClick={startPosing}
                    >
                      <Hand />
                    </Button>
                  </Hint>

                  <Popover>
                    <Hint content={t("skin3d.gear.title")}>
                      <PopoverTrigger asChild>
                        <Button
                          size="icon-sm"
                          variant="outline"
                          disabled={isBusy}
                          aria-label={t("skin3d.gear.title")}
                          className={cn(
                            !isBareOutfit(selected.outfit) && "bg-surface-3",
                          )}
                        >
                          <Swords />
                        </Button>
                      </PopoverTrigger>
                    </Hint>
                    <PopoverContent align="end" className="w-72 p-3">
                      <GearPicker
                        state={game}
                        outfit={selected.outfit}
                        onChange={(outfit) => change({ outfit })}
                      />
                    </PopoverContent>
                  </Popover>
                </div>

                <label className="flex items-center justify-between gap-3 text-sm">
                  {t("skin3d.photo.names")}
                  <Switch
                    checked={named}
                    disabled={isBusy}
                    onCheckedChange={setNamed}
                  />
                </label>
              </StudioSection>

              <StudioSection label={t("skin3d.photo.background")}>
                <SegmentedControl
                  value={background}
                  ariaLabel={t("skin3d.photo.background")}
                  stretch
                  disabled={isBusy}
                  options={BACKGROUNDS.map((value) => ({
                    value,
                    label: t(`skin3d.photo.backgrounds.${value}`),
                  }))}
                  onChange={setBackground}
                />
                {background === "color" ? (
                  <label className="flex items-center gap-2 text-sm">
                    <input
                      type="color"
                      value={color}
                      disabled={isBusy}
                      onChange={(event) => setColor(event.target.value)}
                      className="size-7 shrink-0 cursor-pointer rounded-lg border-0 bg-transparent p-0 [&::-webkit-color-swatch]:rounded-[5px] [&::-webkit-color-swatch]:border-0 [&::-webkit-color-swatch-wrapper]:p-0"
                    />
                    {t("skin3d.photo.pickColor")}
                  </label>
                ) : null}
                {background === "scene" ? (
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={isBusy}
                        aria-label={t("skin3d.scene")}
                        className="justify-between"
                      >
                        <span className="truncate">
                          {game.status === "missing"
                            ? t("skin3d.noGame")
                            : t(`skin3d.scenes.${chosenScene}`)}
                        </span>
                        <ChevronDown />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="start">
                      <SceneMenuItems
                        state={game}
                        scene={chosenScene}
                        time={settings.time}
                        onChange={(patch) => {
                          if (patch.scene === "none") setBackground("none");
                          else changeSettings(patch);
                        }}
                      />
                    </DropdownMenuContent>
                  </DropdownMenu>
                ) : null}
              </StudioSection>

              <StudioSection label={t("skin3d.photo.shot")}>
                <SegmentedControl
                  value={kind}
                  ariaLabel={t("skin3d.photo.shot")}
                  stretch
                  disabled={isBusy}
                  options={SHOT_KINDS.map((value) => ({
                    value,
                    label: t(`skin3d.photo.kinds.${value}`),
                  }))}
                  onChange={setKind}
                />
                <SegmentedControl
                  value={format}
                  ariaLabel={t("skin3d.photo.format")}
                  stretch
                  disabled={isBusy}
                  options={PHOTO_FORMATS.map((value) => ({
                    value,
                    label: t(`skin3d.photo.formats.${value}`),
                  }))}
                  onChange={setFormat}
                />
                <SegmentedControl
                  value={String(edge)}
                  ariaLabel={t("skin3d.photo.size")}
                  stretch
                  disabled={isBusy}
                  options={edges.map((value) => ({
                    value: String(value),
                    label: value === 3840 ? "4K" : `${value}`,
                  }))}
                  onChange={(value) =>
                    (kind === "photo" ? setPhotoEdge : setClipEdge)(
                      Number(value),
                    )
                  }
                />
                {kind === "clip" ? (
                  <label className="flex items-center justify-between gap-3 text-sm">
                    {t("skin3d.photo.turning")}
                    <Switch
                      checked={turning}
                      disabled={isBusy}
                      onCheckedChange={setTurning}
                    />
                  </label>
                ) : null}
              </StudioSection>
            </aside>
          )}
        </div>

        <DialogFooter>
          {isSending ? (
            <>
              <Button
                variant="outline"
                disabled={isBusy}
                onClick={() => setSending(false)}
              >
                <ArrowLeft />
                {t("common.previous")}
              </Button>
              <Button
                disabled={!isReady || !recipient || isBusy}
                onClick={() => void send()}
              >
                {busy === "send" ? <Loader2 className="animate-spin" /> : null}
                {t("screenshots.send.submit")}
              </Button>
            </>
          ) : (
            <>
              <Button
                variant="outline"
                disabled={!isReady || isBusy}
                onClick={() => {
                  setPosing(false);
                  setSending(true);
                }}
              >
                <Send />
                {t("screenshots.send.action")}
              </Button>
              <Button disabled={!isReady || isBusy} onClick={() => void save()}>
                {busy === "save" ? <Loader2 className="animate-spin" /> : null}
                {t("common.save")}
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
