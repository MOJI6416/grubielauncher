import { useEffect, useMemo, useState } from "react";
import type { Gear } from "./engine/actor";
import {
  loadGameAssets,
  readyGameAssets,
  type GameAssets,
} from "./engine/gameAssets";
import { buildGear, isBareOutfit, type Outfit } from "./engine/gear";
import type { Vec3 } from "./engine/math";
import { buildScene, type DayTime } from "./engine/scenes";
import type { Backdrop } from "./engine/viewer";
import type { SceneChoice } from "./stageSettings";
import { ignoreFailure } from "@renderer/utilities/ignoreFailure";

export type GameAssetsState =
  | { status: "idle" | "loading" | "missing"; assets: null }
  | { status: "ready"; assets: GameAssets };

const IDLE: GameAssetsState = { status: "idle", assets: null };
const LOADING: GameAssetsState = { status: "loading", assets: null };
const MISSING: GameAssetsState = { status: "missing", assets: null };

export function useGameAssets(enabled: boolean): GameAssetsState {
  const [state, setState] = useState<GameAssetsState>(() => {
    const assets = readyGameAssets();
    return assets ? { status: "ready", assets } : IDLE;
  });
  const wanted = enabled && state.status !== "ready";

  useEffect(() => {
    if (!wanted) return;

    let cancelled = false;
    setState(LOADING);
    void loadGameAssets().then((assets) => {
      if (cancelled) return;
      setState(assets ? { status: "ready", assets } : MISSING);
    });

    return () => {
      cancelled = true;
    };
  }, [wanted]);

  return state;
}

export function useGear(
  assets: GameAssets | null,
  outfit: Outfit,
): Gear | undefined {
  const [built, setBuilt] = useState<{ outfit: Outfit; gear: Gear } | null>(
    null,
  );
  const bare = isBareOutfit(outfit);

  useEffect(() => {
    if (!assets || bare) return;

    let cancelled = false;
    void buildGear(assets, outfit)
      .then((gear) => {
        if (!cancelled) setBuilt({ outfit, gear });
      })
      .catch(ignoreFailure);

    return () => {
      cancelled = true;
    };
  }, [assets, outfit, bare]);

  return bare ? undefined : built?.gear;
}

const CENTER_SPOT = "0,0";

export function useBackdrop(
  assets: GameAssets | null,
  scene: SceneChoice,
  time: DayTime,
  spots: string = CENTER_SPOT,
): Backdrop | null {
  const [built, setBuilt] = useState<Backdrop | null>(null);
  const places = useMemo(
    () =>
      spots.split(";").map((spot): Vec3 => {
        const [x, z] = spot.split(",").map(Number);
        return [x, 0, z];
      }),
    [spots],
  );

  useEffect(() => {
    if (!assets || scene === "none") return;

    let cancelled = false;
    void buildScene(assets, scene, time, places)
      .then((backdrop) => {
        if (!cancelled) setBuilt(backdrop);
      })
      .catch(ignoreFailure);

    return () => {
      cancelled = true;
    };
  }, [assets, scene, time, places]);

  return scene === "none" ? null : built;
}
