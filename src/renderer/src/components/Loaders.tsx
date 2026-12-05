import { Loader } from "@/types/Loader";
import { Blocks, ChevronDown, Lock } from "@/components/icons";
import { useTranslation } from "react-i18next";
import { cn } from "@/lib/utils";
import fabricIcon from "@renderer/assets/loaders/fabric.svg";
import forgeIcon from "@renderer/assets/loaders/forge.svg";
import neoforgeIcon from "@renderer/assets/loaders/neoforge.svg";
import quiltIcon from "@renderer/assets/loaders/quilt.svg";
import legacyFabricIcon from "@renderer/assets/loaders/legacy-fabric.png";
import ornitheIcon from "@renderer/assets/loaders/ornithe.png";
import btaIcon from "@renderer/assets/loaders/bta.png";
import foxLoaderIcon from "@renderer/assets/loaders/foxloader.png";
import cleanroomIcon from "@renderer/assets/loaders/cleanroom.png";
import { LEGACY_LOADERS } from "@/shared/profileLoaders";
import { Hint } from "@renderer/components/Hint";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { onRadioKeyDown, radioFocusIndex } from "@renderer/utilities/radioKeys";

const LOADER_CHIP =
  "flex h-9 min-w-0 items-center gap-2 rounded-lg bg-surface-2 px-3 text-sm font-medium whitespace-nowrap text-muted-foreground transition-colors hover:bg-surface-3 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none aria-checked:bg-row-selected aria-checked:text-foreground data-[selected]:bg-row-selected data-[selected]:text-foreground disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-surface-2";

type LoaderInfo = {
  name: string;
  short?: string;
  dot: string;
  icon?: string;
};

export const loaders = {
  vanilla: { name: "Vanilla", dot: "bg-loader-vanilla" },
  forge: { name: "Forge", dot: "bg-loader-forge", icon: forgeIcon },
  neoforge: { name: "NeoForge", dot: "bg-loader-neoforge", icon: neoforgeIcon },
  fabric: { name: "Fabric", dot: "bg-loader-fabric", icon: fabricIcon },
  quilt: { name: "Quilt", dot: "bg-loader-quilt", icon: quiltIcon },
  "legacy-fabric": {
    name: "Legacy Fabric",
    dot: "bg-loader-legacy-fabric",
    icon: legacyFabricIcon,
  },
  babric: {
    name: "Babric",
    dot: "bg-loader-babric",
    icon: fabricIcon,
  },
  ornithe: {
    name: "Ornithe",
    dot: "bg-loader-ornithe",
    icon: ornitheIcon,
  },
  "bta-babric": {
    name: "BTA (Babric)",
    short: "BTA",
    dot: "bg-loader-bta",
    icon: btaIcon,
  },
  foxloader: {
    name: "ReIndev (FoxLoader)",
    short: "ReIndev",
    dot: "bg-loader-foxloader",
    icon: foxLoaderIcon,
  },
  cleanroom: {
    name: "Cleanroom",
    dot: "bg-loader-cleanroom",
    icon: cleanroomIcon,
  },
} satisfies Record<Loader, LoaderInfo> as Record<Loader, LoaderInfo>;

const OLD_VERSION_LOADERS: Loader[] = [
  ...LEGACY_LOADERS,
  "bta-babric",
  "foxloader",
  "cleanroom",
];

export const LOADER_ORDER: Loader[] = [
  "vanilla",
  "fabric",
  "neoforge",
  "forge",
  "quilt",
];

export function getLoaderInfo(loader?: string): LoaderInfo {
  if (loader && loader in loaders) {
    return loaders[loader as Loader];
  }

  return loaders.vanilla;
}

export function LoaderIcon({
  loader,
  className,
}: {
  loader: Loader;
  className?: string;
}) {
  const info = getLoaderInfo(loader);

  if (!info.icon) {
    return <Blocks className={cn("text-loader-vanilla", className)} />;
  }

  return (
    <img
      src={info.icon}
      alt=""
      aria-hidden
      draggable={false}
      className={cn("object-contain", className)}
    />
  );
}

export function LoaderLabel({
  loader,
  className = "",
  textClassName = "",
}: {
  loader?: string;
  className?: string;
  textClassName?: string;
}) {
  const info = getLoaderInfo(loader);

  return (
    <span
      className={`inline-flex min-w-0 items-center gap-1.5 align-middle ${className}`.trim()}
    >
      <span className={`size-1.5 shrink-0 rounded-full ${info.dot}`} />
      <Hint content={info.name} variant="text" truncatedOnly>
        <span className={`truncate leading-tight ${textClassName}`.trim()}>
          {info.name}
        </span>
      </Hint>
    </span>
  );
}

export function LoaderPicker({
  value,
  onSelect,
  isLocked = false,
  unavailable = {},
}: {
  value: Loader;
  onSelect: (loader: Loader) => void;
  isLocked?: boolean;
  unavailable?: Partial<Record<Loader, string>>;
}) {
  const { t } = useTranslation();
  const legacy = OLD_VERSION_LOADERS.includes(value) ? value : null;
  const enabled = LOADER_ORDER.map(
    (loader) => !(isLocked && value !== loader) && !unavailable[loader],
  );

  return (
    <div
      role="radiogroup"
      aria-label={t("versions.loader")}
      className="flex min-w-0 flex-wrap items-center gap-2"
      onKeyDown={(event) =>
        onRadioKeyDown(event, LOADER_ORDER, value, onSelect, enabled)
      }
    >
      {LOADER_ORDER.map((loader, index) => {
        const reason = unavailable[loader];
        const isSelected = value === loader;

        return (
          <Hint
            key={loader}
            content={reason || t(`versions.loaderAbout.${loader}`)}
          >
            <button
              type="button"
              role="radio"
              aria-checked={isSelected}
              disabled={!enabled[index]}
              tabIndex={
                index === radioFocusIndex(LOADER_ORDER, value, enabled) ? 0 : -1
              }
              onClick={() => onSelect(loader)}
              className={LOADER_CHIP}
            >
              <LoaderIcon loader={loader} className="size-4 shrink-0" />
              {loader === "vanilla" ? t("newInstance.vanilla") : loaders[loader].name}
              {reason && <Lock className="size-3.5 shrink-0 text-faint" />}
            </button>
          </Hint>
        );
      })}

      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            data-selected={legacy !== null || undefined}
            disabled={isLocked && legacy === null}
            className={cn(LOADER_CHIP, legacy === null && "bg-transparent")}
          >
            {legacy && <LoaderIcon loader={legacy} className="size-4 shrink-0" />}
            {legacy
              ? (loaders[legacy].short ?? loaders[legacy].name)
              : t("versions.legacyLoaders")}
            <ChevronDown className="size-4 shrink-0 text-faint" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="min-w-64">
          <DropdownMenuRadioGroup
            value={legacy ?? ""}
            onValueChange={(next) => onSelect(next as Loader)}
          >
            {OLD_VERSION_LOADERS.map((loader) => {
              const reason = unavailable[loader];

              return (
                <DropdownMenuRadioItem
                  key={loader}
                  value={loader}
                  disabled={(isLocked && value !== loader) || !!reason}
                  className="gap-2.5"
                >
                  <LoaderIcon loader={loader} className="size-4 shrink-0" />
                  <span className="grid min-w-0">
                    <span className="truncate">{loaders[loader].name}</span>
                    <span className="truncate text-xs text-muted-foreground">
                      {reason || t(`versions.loaderAbout.${loader}`)}
                    </span>
                  </span>
                </DropdownMenuRadioItem>
              );
            })}
          </DropdownMenuRadioGroup>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
