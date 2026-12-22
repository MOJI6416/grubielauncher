import { useCallback, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Loader2, X } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { Hint } from "@renderer/components/Hint";
import { PlayerHead } from "@renderer/features/accounts/AccountHead";
import type { Actor } from "./engine/actor";
import type { Outfit } from "./engine/gear";
import type { SkinViewer } from "./engine/viewer";
import { useMotionLook, type Motion } from "./motion";
import { useCanLoadSkin, type SkinOwner } from "./playerSkin";
import { SkinHead } from "./SkinHead";
import { StageActor } from "./StageActor";
import type { StudioLook } from "./studioStart";
import type { ActorLook } from "./useActorLook";
import { useGear, type GameAssetsState } from "./useGameAssets";

export interface Person {
  key: string;
  name: string;
  look: StudioLook;
  motion: Motion;
  outfit: Outfit;
}

export interface PersonView {
  outer: NonNullable<ActorLook["outerLayer"]>;
  named: boolean;
  tagWidth?: number;
  isPosing: boolean;
}

export interface StudioFriend {
  user: SkinOwner & { _id: string };
}

export function usePersonLook(
  person: Person,
  game: GameAssetsState,
  { outer, named, tagWidth, isPosing }: PersonView,
): ActorLook {
  const motion = useMotionLook(person.motion);
  const gear = useGear(game.assets, person.outfit);

  return {
    ...person.look,
    ...motion,
    gear,
    outerLayer: outer,
    nameTag: named && person.name ? person.name : null,
    nameTagWidth: tagWidth,
    instantPose: isPosing,
  };
}

export function StudioGuest({
  viewer,
  person,
  game,
  view,
  x,
  z,
  onActor,
}: {
  viewer: SkinViewer;
  person: Person;
  game: GameAssetsState;
  view: PersonView;
  x: number;
  z: number;
  onActor: (key: string, actor: Actor | null) => void;
}) {
  const look = usePersonLook(person, game, view);
  const { key } = person;
  const report = useCallback(
    (actor: Actor | null) => onActor(key, actor),
    [key, onActor],
  );

  return (
    <StageActor viewer={viewer} look={look} x={x} z={z} onActor={report} />
  );
}

export function StudioSection({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <section className="grid gap-1.5" aria-label={label}>
      <span className="text-xs font-medium text-muted-foreground">{label}</span>
      {children}
    </section>
  );
}

function FriendButton<T extends StudioFriend>({
  friend,
  isLoading,
  isBlocked,
  onPick,
}: {
  friend: T;
  isLoading: boolean;
  isBlocked: boolean;
  onPick: (friend: T) => void;
}) {
  const canLoad = useCanLoadSkin(friend.user.platform);

  return (
    <button
      type="button"
      disabled={isBlocked || !canLoad}
      onClick={() => onPick(friend)}
      className="flex h-9 min-w-0 items-center gap-2 rounded-lg px-2 text-left text-sm transition-colors outline-none hover:bg-row-hover focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
    >
      <PlayerHead user={friend.user} size={24} />
      <span className="min-w-0 flex-1 truncate">{friend.user.nickname}</span>
      {isLoading ? <Loader2 className="size-4 animate-spin" /> : null}
    </button>
  );
}

export function FriendChoice<T extends StudioFriend>({
  friends,
  loadingKey,
  onPick,
}: {
  friends: T[];
  loadingKey: string | null;
  onPick: (friend: T) => void;
}) {
  const { t } = useTranslation();

  if (friends.length === 0) {
    return (
      <p className="p-2 text-xs text-muted-foreground">
        {t("skin3d.photo.noFriends")}
      </p>
    );
  }

  return (
    <div className="grid gap-0.5">
      {friends.map((friend) => (
        <FriendButton
          key={friend.user._id}
          friend={friend}
          isLoading={loadingKey === friend.user._id}
          isBlocked={loadingKey !== null}
          onPick={onPick}
        />
      ))}
    </div>
  );
}

export function MotionLabel({ motion }: { motion: Motion }) {
  const { t } = useTranslation();
  const label =
    motion.kind === "clip"
      ? t(`skinStage.animations.${motion.clip}`)
      : motion.kind === "preset"
        ? t(`skin3d.poses.${motion.preset}`)
        : t("skin3d.motion.ownShort");

  return <span className="truncate">{label}</span>;
}

export function PersonChip({
  person,
  isSelected,
  disabled,
  onSelect,
  onRemove,
}: {
  person: Person;
  isSelected: boolean;
  disabled: boolean;
  onSelect: () => void;
  onRemove?: () => void;
}) {
  const { t } = useTranslation();
  const name = person.name || t("skin3d.photo.unnamed");

  return (
    <span
      className={cn(
        "flex h-8 max-w-full items-center rounded-lg transition-colors",
        isSelected ? "bg-row-selected" : "bg-surface-3 hover:bg-accent",
      )}
    >
      <button
        type="button"
        aria-pressed={isSelected}
        disabled={disabled}
        onClick={onSelect}
        className="flex h-full min-w-0 items-center gap-1.5 rounded-lg px-1.5 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <SkinHead url={person.look.skinUrl} size={20} />
        <span className="max-w-24 truncate">{name}</span>
      </button>
      {onRemove ? (
        <Hint content={t("skin3d.photo.remove", { name })}>
          <Button
            size="icon-xs"
            variant="ghost"
            disabled={disabled}
            aria-label={t("skin3d.photo.remove", { name })}
            onClick={onRemove}
          >
            <X />
          </Button>
        </Hint>
      ) : null}
    </span>
  );
}
