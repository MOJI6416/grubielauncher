import { Database, Earth, Palette, Plug, Puzzle, SunMoon } from "@/components/icons";
import {
  IProject,
  IVersion as ModVersion,
  ProjectType,
  Provider,
} from "@/types/ModManager";
import type { Loader } from "@/types/Loader";
import { ContentEntry } from "./entries";

export const PROJECT_TYPE_ICONS: Partial<Record<ProjectType, typeof Puzzle>> = {
  [ProjectType.MOD]: Puzzle,
  [ProjectType.RESOURCEPACK]: Palette,
  [ProjectType.SHADER]: SunMoon,
  [ProjectType.DATAPACK]: Database,
  [ProjectType.WORLD]: Earth,
  [ProjectType.PLUGIN]: Plug,
};

export type Scope = "library" | Provider.CURSEFORGE | Provider.MODRINTH;

export interface DetailState {
  entry: ContentEntry;
  project: IProject | null;
  versions: ModVersion[];
  selectedVersionId: string | null;
  isLoading: boolean;
  error: boolean;
  depsError: boolean;
  loader?: Loader;
}
