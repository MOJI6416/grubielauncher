import { Dispatch, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import {
  CircleCheck,
  Gauge,
  Loader2,
  RotateCw,
  TriangleAlert,
} from "@/components/icons";
import {
  forgeFit,
  optifineBuildsFor,
  optifineLabel,
  optifineOffer,
  toOptiFineChoice,
} from "@/shared/optifine";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { Hint } from "@renderer/components/Hint";
import { HelpHint } from "@renderer/components/layout/HelpHint";
import { countFeature } from "@renderer/features/usage/usage";
import { takeNewInstancePreset } from "@renderer/features/instances/newInstance";
import type {
  NewInstanceAction,
  NewInstanceState,
} from "@renderer/features/newInstance/state";
import { useOptiFineBuilds, useOptiFineStored } from "./useOptiFineBuilds";
import { hasSodiumIris, resolveSodiumIris } from "./optifineActions";

const NONE = "none";

function useSwitchToSodiumIris(dispatch: Dispatch<NewInstanceAction>) {
  const { t } = useTranslation();
  const [isResolving, setIsResolving] = useState(false);

  const run = (minecraft: string) => {
    dispatch({ type: "applyLoaderPreset", loader: "fabric", minecraft });
    setIsResolving(true);
    resolveSodiumIris(minecraft, "fabric")
      .then((mods) => {
        if (mods.length === 0) throw new Error("nothing resolved");
        dispatch({ type: "setMods", mods });
      })
      .catch(() => toast.error(t("optifine.create.sodiumFailed")))
      .finally(() => setIsResolving(false));
  };

  return { run, isResolving };
}

export function useNewInstancePreset(dispatch: Dispatch<NewInstanceAction>) {
  const { run } = useSwitchToSodiumIris(dispatch);
  const appliedRef = useRef(false);

  useEffect(() => {
    if (appliedRef.current) return;
    appliedRef.current = true;

    const preset = takeNewInstancePreset();
    if (!preset) return;
    if (preset.sodiumIris && preset.loader === "fabric") {
      run(preset.minecraft);
      return;
    }
    dispatch({
      type: "applyLoaderPreset",
      loader: preset.loader,
      minecraft: preset.minecraft,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}

const CELL =
  "flex h-9 min-w-0 flex-1 basis-64 items-center gap-2 rounded-lg bg-surface-2 pr-1 pl-3";

function Cell({ children }: { children: React.ReactNode }) {
  const { t } = useTranslation();

  return (
    <div className={CELL}>
      <Gauge className="size-4 shrink-0 text-faint" />
      <span className="shrink-0 text-body text-muted-foreground">
        {t("optifine.title")}
      </span>
      {children}
    </div>
  );
}

export function OptiFineCreateRow({
  state,
  dispatch,
}: {
  state: NewInstanceState;
  dispatch: Dispatch<NewInstanceAction>;
}) {
  const { t } = useTranslation();
  const minecraft = state.minecraftVersion?.id;
  const offer = minecraft ? optifineOffer(minecraft, state.loader) : null;
  const catalog = useOptiFineBuilds(minecraft, offer === "optifine");
  const sodium = useSwitchToSodiumIris(dispatch);

  const builds = useMemo(
    () =>
      minecraft
        ? optifineBuildsFor(catalog.builds, minecraft, state.loader)
        : [],
    [catalog.builds, minecraft, state.loader],
  );
  const selected = builds.find((build) => build.file === state.optifine?.file);
  const stored = useOptiFineStored(state.optifine);

  if (!minecraft) return null;

  if (offer === "sodium") {
    return (
      <Cell>
        <Hint content={t("optifine.sodium.better")} variant="text" truncatedOnly>
          <span className="min-w-0 truncate text-body text-foreground">
            {t("optifine.sodium.better")}
          </span>
        </Hint>
        <HelpHint content={t("optifine.sodium.why")} />
        <Button
          type="button"
          size="xs"
          variant="outline"
          className="ml-auto shrink-0"
          disabled={sodium.isResolving}
          onClick={() => {
            countFeature("optifine.sodium");
            sodium.run(minecraft);
          }}
        >
          {sodium.isResolving && <Loader2 className="animate-spin" />}
          {t("optifine.sodium.action")}
        </Button>
      </Cell>
    );
  }

  if (offer !== "optifine") {
    if (state.loader === "fabric" && hasSodiumIris(state.mods)) {
      return (
        <div className={CELL}>
          <CircleCheck className="size-4 shrink-0 text-success" />
          <Hint
            content={t("optifine.create.sodiumAdded")}
            variant="text"
            truncatedOnly
          >
            <span className="min-w-0 truncate text-body text-muted-foreground">
              {t("optifine.create.sodiumAdded")}
            </span>
          </Hint>
        </div>
      );
    }
    return null;
  }

  const fit =
    selected && state.loader === "forge"
      ? forgeFit(selected, state.loaderVersion?.id)
      : "ok";

  if (catalog.isLoading) {
    return (
      <Cell>
        <Loader2 className="ml-auto size-4 shrink-0 animate-spin text-faint" />
      </Cell>
    );
  }

  if (catalog.failed) {
    return (
      <Cell>
        <Hint content={t("optifine.list.siteFailed")} variant="text" truncatedOnly>
          <span className="min-w-0 truncate text-body text-muted-foreground">
            {t("optifine.list.siteFailed")}
          </span>
        </Hint>
        <Button
          type="button"
          size="xs"
          variant="ghost"
          className="ml-auto shrink-0"
          onClick={catalog.reload}
        >
          <RotateCw />
          {t("common.retry")}
        </Button>
      </Cell>
    );
  }

  if (builds.length === 0) {
    const empty = t(
      state.loader === "forge" ? "optifine.list.emptyForge" : "optifine.list.empty",
      { version: minecraft },
    );
    return (
      <Cell>
        <Hint content={empty} variant="text" truncatedOnly>
          <span className="ml-auto min-w-0 truncate pr-2 text-body text-faint">
            {empty}
          </span>
        </Hint>
      </Cell>
    );
  }

  return (
    <Cell>
      {selected &&
        (fit === "older" ? (
          <Hint
            content={t("optifine.notes.forgeOlder", { version: selected.forge })}
            className="max-w-72"
          >
            <TriangleAlert className="size-4 shrink-0 text-warning" />
          </Hint>
        ) : stored ? (
          <Hint content={t("optifine.create.stored")}>
            <CircleCheck className="size-4 shrink-0 text-success" />
          </Hint>
        ) : (
          <HelpHint content={t("optifine.create.willDownload")} />
        ))}
      <Select
        value={selected?.file ?? NONE}
        onValueChange={(value) => {
          const build = builds.find((item) => item.file === value);
          dispatch({
            type: "setOptiFine",
            value: build ? toOptiFineChoice(build) : null,
          });
        }}
      >
        <SelectTrigger
          size="sm"
          className="ml-auto h-7 w-auto max-w-44 min-w-0 text-xs"
          aria-label={t("optifine.title")}
        >
          <SelectValue />
        </SelectTrigger>
        <SelectContent align="end">
          <SelectItem value={NONE}>{t("optifine.create.none")}</SelectItem>
          {builds.map((build) => (
            <SelectItem key={build.file} value={build.file}>
              <span className="font-mono">{optifineLabel(build.edition)}</span>
              {build.date && (
                <span className="ml-1.5 text-xs text-faint tabular-nums">
                  {build.date}
                </span>
              )}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </Cell>
  );
}
