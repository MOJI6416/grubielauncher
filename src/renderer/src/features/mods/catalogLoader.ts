import { Loader } from "@/types/Loader";
import { ILocalProject, ProjectType } from "@/types/ModManager";
import { normalizeProjectTitle } from "@renderer/utilities/mod";

const CONNECTOR_IDS = new Set(["u58R1TMW", "890127", "connector"]);

export function catalogLoaderOptions(
  instanceLoader: Loader | undefined,
  projectType: ProjectType,
): Loader[] {
  if (projectType !== ProjectType.MOD || !instanceLoader) return [];

  if (
    instanceLoader === "forge" ||
    instanceLoader === "neoforge" ||
    instanceLoader === "quilt"
  ) {
    return [instanceLoader, "fabric"];
  }

  if (instanceLoader === "legacy-fabric") return [instanceLoader, "fabric"];

  return [];
}

export const ALL_LOADERS = "all";

export type CatalogLoaderChoice = Loader | typeof ALL_LOADERS;

export function catalogLoaderChoices(
  instanceLoader: Loader | undefined,
  projectType: ProjectType,
): CatalogLoaderChoice[] {
  const options = catalogLoaderOptions(instanceLoader, projectType);
  if (options.length < 2 || instanceLoader === "legacy-fabric") return options;
  return [...options, ALL_LOADERS];
}

export function projectLoaderOrder(
  projectLoaders: string[] | undefined,
  instanceLoader: Loader | undefined,
  options: Loader[],
): Loader[] {
  const ordered = [
    ...options.filter((item) => item === instanceLoader),
    ...options.filter((item) => item !== instanceLoader),
  ];
  if (!projectLoaders?.length) return ordered;
  const known = ordered.filter((item) => projectLoaders.includes(item));
  return known.length > 0 ? known : ordered;
}

export function foreignCatalogLoader(
  projectLoaders: string[] | undefined,
  instanceLoader: Loader | undefined,
  options: Loader[],
): Loader | undefined {
  if (!projectLoaders?.length || !instanceLoader) return undefined;
  if (projectLoaders.includes(instanceLoader)) return undefined;
  return options.find(
    (item) => item !== instanceLoader && projectLoaders.includes(item),
  );
}

export function catalogLoaderHintKey(
  instanceLoader: Loader | undefined,
): string {
  if (instanceLoader === "quilt") return "modManager.catalogLoaderHintQuilt";
  if (instanceLoader === "legacy-fabric") {
    return "modManager.catalogLoaderHintLegacyFabric";
  }
  return "modManager.catalogLoaderHint";
}

export function sharedTagLoader(
  instanceLoader: Loader | undefined,
  requested: Loader,
  projectType: ProjectType,
): Loader | undefined {
  if (instanceLoader !== "legacy-fabric" || projectType !== ProjectType.MOD) {
    return undefined;
  }
  if (requested === "legacy-fabric") return "fabric";
  return requested === "fabric" ? "legacy-fabric" : undefined;
}

export function skipsDependencies(
  instanceLoader: Loader | undefined,
  installLoader: Loader | undefined,
): boolean {
  if (!installLoader || installLoader === instanceLoader) return false;
  return instanceLoader !== "legacy-fabric";
}

export function needsConnector(
  instanceLoader: Loader | undefined,
  browseLoader: Loader | undefined,
): boolean {
  return (
    browseLoader === "fabric" &&
    (instanceLoader === "forge" || instanceLoader === "neoforge")
  );
}

export function hasConnector(mods: ILocalProject[]): boolean {
  return mods.some(
    (mod) =>
      CONNECTOR_IDS.has(mod.id) ||
      normalizeProjectTitle(mod.title) === "sinytraconnector",
  );
}
