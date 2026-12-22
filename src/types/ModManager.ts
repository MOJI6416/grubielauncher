import { Loader } from "./Loader";
import type { IJarMod, ILaunchOverride } from "./IVersion";
import type { IModpackSource } from "./ModpackSource";

export interface ISearchData {
  projects: IProject[];
  limit: number;
  offset: number;
  total: number;
  error?: boolean;
}

export enum ProjectType {
  MOD = "mod",
  RESOURCEPACK = "resourcepack",
  SHADER = "shader",
  PLUGIN = "plugin",
  MODPACK = "modpack",
  WORLD = "world",
  DATAPACK = "datapack",
}

export enum Provider {
  CURSEFORGE = "curseforge",
  MODRINTH = "modrinth",
  LOCAL = "local",
  OTHER = "other",
}

export interface IProject {
  id: string;
  title: string;
  description: string;
  projectType: ProjectType;
  iconUrl: string | null;
  versions: IVersion[];
  provider: Provider;
  url: string;
  gallery: {
    title: string;
    url: string;
    description: string;
  }[];
  body: string;
  stats?: IProjectStats;
  author?: IProjectAuthor;
  loaders?: string[];
}

export interface IProjectAuthor {
  id: string;
  name: string;
}

export interface IProjectStats {
  downloads?: number;
  follows?: number;
  dateCreated?: string;
  dateModified?: string;
}

export interface ILocalProject {
  title: string;
  description: string;
  projectType: ProjectType;
  iconUrl: string | null;
  url: string;
  provider: Provider;
  id: string;
  version: ILocalVersion | null;
  updatedAt?: string;
  loader?: Loader;
  pinned?: boolean;
  standalone?: boolean;
}

export interface ILocalVersion {
  id: string;
  files: ILocalFile[];
  dependencies: ILocalDependency[];
}

export interface ILocalDependency {
  title: string;
  projectId?: string;
  relationType: DependencyType;
}

export interface LocalModDependencies {
  provides: string[];
  requires: string[];
  embedded?: string[];
}

export type LocalModDependencyIndex = Record<string, LocalModDependencies>;

export interface ILocalFile {
  filename: string;
  size: number;
  sha1: string;
  url: string;
  localPath?: string;
  isServer: boolean;
  isClient?: boolean;
  disabled?: boolean;
}

export interface IFilterGroup {
  title: string;
  items: IFilterItem[];
}

export interface IFilterItem {
  name: string;
  icon?: string;
  id?: string;
}

export interface IVersion {
  id: string;
  name: string;
  versionNumber?: string;
  dependencies: IVersionDependency[];
  downloads: number;
  files: ILocalFile[];
  releaseType?: VersionReleaseType;
  datePublished?: string;
  gameVersions?: string[];
  changelog?: string;
}

export type VersionReleaseType = "release" | "beta" | "alpha";

export interface IVersionDependency {
  projectId: string;
  versionId: string | null;
  project: IProject | null;
  relationType: DependencyType;
}

export enum DependencyType {
  REQUIRED = "required",
  OPTIONAL = "optional",
  INCOMPATIBLE = "incompatible",
  EMBEDDED = "embedded",
}

export interface IModpack {
  name: string;
  version: string;
  image: string | undefined;
  loader: Loader | undefined;
  loaderVersion?: string;
  folderPath: string;
  mods: ILocalProject[];
  versionId?: string;
  extraFiles?: IModpackExtraFile[];
  jarMods?: IJarMod[];
  mainJar?: IJarMod;
  launchOverride?: ILaunchOverride;
  source?: IModpackSource;
  optional?: string[];
  versionLabel?: string;
}

export interface IModpackExtraFile {
  path: string;
  url: string;
  sha1: string;
  size: number;
  isClient: boolean;
  isServer: boolean;
}

export interface ILocalFileInfo {
  kind?: ProjectType | null;
  name: string;
  version: string | null;
  description: string;
  url: string;
  filename: string;
  size: number;
  path: string;
  id: string;
  sha1: string;
  icon: string | null;
}

export interface ILocalIdentifyRequest {
  key: string;
  path: string;
  sha1: string;
  projectType: ProjectType;
  gameVersion?: string;
}

export interface ILocalIdentifyMatch {
  key: string;
  provider: Provider.CURSEFORGE | Provider.MODRINTH;
  project: IProject;
  version: IVersion;
  loaders: string[];
}

export interface ILocalIdentifyResult {
  matches: ILocalIdentifyMatch[];
  unavailable: Provider[];
}

export interface ICatalogPresenceItem {
  key: string;
  sha1?: string;
  path?: string;
  url?: string;
}

export interface ICatalogPresenceResult {
  unknown: string[];
  unchecked: string[];
}

export type TrashReason = "updated" | "removed" | "foreign";

export interface IAddedLocalProject {
  project: IProject;
  status: "valid" | "duplicate" | "invalid";
  fileName?: string;
  size?: number;
  deletedAt?: number | null;
  deletedReason?: TrashReason;
  disabled?: boolean;
}
