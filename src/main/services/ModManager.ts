import {
  DependencyType,
  IFilterGroup,
  ILocalIdentifyMatch,
  ILocalIdentifyRequest,
  ILocalIdentifyResult,
  IProject,
  ISearchData,
  IVersion,
  IVersionDependency,
  ProjectType,
  Provider
} from '@/types/ModManager'
import { isSourceUnreachable } from '@/shared/errors'
import { curseForgeCategories, modrinthCategories } from '@/shared/modCategories'
import { LOADERS_WITHOUT_CURSEFORGE_MODS } from '@/shared/loaderCompat'
import type { IModpackSource } from '@/types/ModpackSource'
import type { ModrinthServerPack } from '@/types/ModrinthServers'
import type { CatalogLink } from '@/types/DeepLink'
import type { CatalogLinkResolution, ModrinthCollectionImport } from '@/types/Catalog'
import { CurseForge } from './CurseForge'
import { ModTypeClassIds, ModsSearchSortField } from '@/types/CurseForge'
import {
  IProject as ModrinthProject,
  IVersion as ModrinthVersion,
  ProjectType as ModrinthProjectType,
  SortValue
} from '@/types/Modrinth'
import { Modrinth } from './Modrinth'
import { ServerCore } from '@/types/Server'
import { Loader } from '@/types/Loader'
import { LegacyLoader, fabricFamilyFor, isLegacyLoader } from '@/shared/profileLoaders'
import { VersionsService } from './Versions'
import {
  cfFileToVersion,
  cfModToProject,
  loaderToCfLoader,
  modrinthRunsOnClient,
  mrProjectToProject,
  mrVersionToVersion,
  sortVersionsByDate
} from '../utilities/modManager'
import { fileCurseForgeFingerprint } from '../utilities/cfFingerprint'
import { getSha1 } from '../utilities/files'
import {
  catalogPresence,
  downloadCapped,
  type PresenceItem,
  type PresenceResult
} from '../utilities/catalogPresence'
import { readFile } from 'fs/promises'
import pLimit from 'p-limit'

const SHA1_PATTERN = /^[0-9a-f]{40}$/
const MODRINTH_HASH_BATCH = 500
const MODRINTH_PROJECT_BATCH = 100
const FINGERPRINT_CONCURRENCY = 4
const CURSEFORGE_LOADER_NAMES = new Set(['forge', 'neoforge', 'fabric', 'quilt'])

async function legacyModpackVersions(loader: LegacyLoader, version: string | undefined) {
  if (version) return fabricFamilyFor(version) === loader ? [version] : []

  const all = (await VersionsService.getVersions('vanilla', true)) ?? []
  return all
    .filter((item) => item.type !== 'snapshot' && fabricFamilyFor(item.id) === loader)
    .map((item) => item.id)
}

function modpackLoader(loader: Loader | undefined, projectType: ProjectType) {
  return projectType === ProjectType.MODPACK && isLegacyLoader(loader) ? 'fabric' : loader
}

export function searchLoaders(value: unknown): Loader[] | undefined {
  if (!Array.isArray(value)) return undefined
  const loaders = [
    ...new Set(
      value.filter(
        (item): item is Loader => typeof item === 'string' && CURSEFORGE_LOADER_NAMES.has(item)
      )
    )
  ].slice(0, 4)
  return loaders.length > 1 ? loaders : undefined
}

function chunk<T>(items: T[], size: number): T[][] {
  const chunks: T[][] = []
  for (let index = 0; index < items.length; index += size) {
    chunks.push(items.slice(index, index + size))
  }
  return chunks
}

export class ModManager {
  static async search(
    query: string,
    provider: Provider,
    options: {
      version: string | undefined
      loader: Loader | ServerCore | undefined
      loaders?: Loader[]
      projectType: ProjectType
      sort: string
      filter: string[]
      author?: string
    },
    pagination: {
      offset: number
      limit: number
    }
  ): Promise<ISearchData> {
    const { version, loader, projectType, sort, filter } = options
    const loaders = projectType === ProjectType.MOD ? searchLoaders(options.loaders) : undefined
    const author =
      typeof options.author === 'string' && options.author.trim()
        ? options.author.trim()
        : undefined

    const data: ISearchData = {
      projects: [],
      limit: pagination.limit,
      offset: 0,
      total: 0
    }

    try {
      if (
        provider == 'curseforge' &&
        projectType == ProjectType.MOD &&
        loader &&
        LOADERS_WITHOUT_CURSEFORGE_MODS.has(loader)
      ) {
        return data
      }

      if (projectType == ProjectType.MODPACK && isLegacyLoader(loader)) {
        if (provider != 'modrinth') return data

        const versions = await legacyModpackVersions(loader, version)
        if (versions.length === 0) return data

        const modrinth = await Modrinth.search(
          query,
          {
            loader: 'fabric',
            versions,
            projectType,
            sort: sort != '' ? SortValue[sort] : undefined,
            category: filter,
            author
          },
          pagination
        )
        if (!modrinth) return { ...data, error: true }

        return {
          projects: modrinth.hits.map((hit) => mrProjectToProject(hit, projectType)),
          limit: modrinth.limit,
          offset: modrinth.offset,
          total: modrinth.total_hits
        }
      }

      if (provider == 'curseforge') {
        let cfSortField: ModsSearchSortField = ModsSearchSortField.Popularity

        if (sort && sort !== '') {
          const mapped = (ModsSearchSortField as any)[sort]
          if (typeof mapped === 'number') cfSortField = mapped as ModsSearchSortField
        }

        const curseforge = await CurseForge.search(
          query,
          {
            loader: loader ? loaderToCfLoader(loader) : undefined,
            loaders: loaders?.map(loaderToCfLoader),
            version: version,
            modType: ModTypeClassIds[projectType],
            sortField: cfSortField,
            category: filter,
            authorId: author && /^\d+$/.test(author) ? author : undefined
          },
          {
            offset: pagination.offset,
            limit: pagination.limit
          }
        )

        if (!curseforge) return { ...data, error: true }

        curseforge.data.forEach((mod) => {
          data.projects.push(cfModToProject(mod))
        })

        data.total =
          curseforge.pagination.totalCount <= 10000 ? curseforge.pagination.totalCount : 10000

        data.limit = curseforge.pagination.pageSize
        data.offset = curseforge.pagination.index
      } else if (provider == 'modrinth') {
        const modrinth = await Modrinth.search(
          query,
          {
            loader,
            loaders,
            projectType,
            version: version,
            sort: sort != '' ? SortValue[sort] : undefined,
            category: filter,
            author
          },
          {
            offset: pagination.offset,
            limit: pagination.limit
          }
        )

        if (!modrinth) return { ...data, error: true }

        modrinth.hits.forEach((project) => {
          data.projects.push(mrProjectToProject(project, projectType))
        })

        data.total = modrinth.total_hits
        data.limit = modrinth.limit
        data.offset = modrinth.offset
      }

      return data
    } catch (error) {
      if (isSourceUnreachable(error)) throw error
      return { ...data, error: true }
    }
  }

  static getSort(provider: Provider): string[] {
    if (provider == Provider.CURSEFORGE) {
      return Object.keys(ModsSearchSortField).filter((key) => isNaN(Number(key)))
    } else if (provider == Provider.MODRINTH) {
      return Object.keys(SortValue).filter((key) => isNaN(Number(key)))
    }

    return []
  }

  static async getFilter(provider: Provider, projectType: ProjectType): Promise<IFilterGroup[]> {
    if (provider == Provider.CURSEFORGE) {
      const filters = await CurseForge.getFilter(ModTypeClassIds[projectType])

      if (!filters) return []

      return [
        {
          title: 'Categories',
          items: filters.map((f) => ({
            name: f.name,
            icon: f.iconUrl,
            id: f.id.toString()
          }))
        }
      ]
    } else if (provider == Provider.MODRINTH) {
      let pType = projectType
      if (pType == ProjectType.PLUGIN) pType = ProjectType.MOD

      const filters = await Modrinth.getFilter(pType as ModrinthProjectType)

      if (!filters) return []

      const groups = [...new Set(filters.map((f) => f.header))]

      return groups.map((g) => ({
        title: g,
        items: filters
          .filter((f) => f.header == g)
          .map((f) => ({
            name: f.name,
            icon: f.icon
          }))
      }))
    }

    return []
  }

  static async getProject(provider: Provider, projectId: string): Promise<IProject | null> {
    try {
      if (provider == Provider.CURSEFORGE) {
        const mod = await CurseForge.get(Number(projectId))

        if (!mod) return null

        const description = await CurseForge.getModDescription(Number(projectId))

        return { ...cfModToProject(mod), body: description || '' }
      } else if (provider == Provider.MODRINTH) {
        const [project, author] = await Promise.all([
          Modrinth.get(projectId),
          Modrinth.getAuthor(projectId)
        ])

        if (!project) return null

        const mapped = mrProjectToProject(project, project.project_type as ProjectType)
        return author ? { ...mapped, author: { id: author, name: author } } : mapped
      }

      return null
    } catch (error) {
      if (isSourceUnreachable(error)) throw error
      return null
    }
  }

  static async resolveLink(
    provider: Provider,
    ref: string,
    projectType?: ProjectType
  ): Promise<IProject | null> {
    if (provider == Provider.MODRINTH || /^\d+$/.test(ref)) {
      return await ModManager.getProject(provider, ref)
    }

    if (provider != Provider.CURSEFORGE || !projectType) return null

    try {
      const found = await CurseForge.search(
        '',
        { modType: ModTypeClassIds[projectType], category: [], slug: ref },
        { offset: 0, limit: 1 }
      )
      const mod = found?.data.find((item) => item.slug?.toLowerCase() === ref.toLowerCase())
      return mod ? cfModToProject(mod) : null
    } catch (error) {
      if (isSourceUnreachable(error)) throw error
      return null
    }
  }

  static async resolveCatalogLink(link: CatalogLink): Promise<CatalogLinkResolution | null> {
    if (link.provider == Provider.CURSEFORGE) {
      const project = await ModManager.getProject(Provider.CURSEFORGE, link.id)
      return project ? { project, ...(link.fileId ? { versionId: link.fileId } : {}) } : null
    }

    if (link.target == 'version') {
      const version = await Modrinth.getVersion(link.id)
      const projectId = (version as { project_id?: unknown } | null)?.project_id
      if (typeof projectId !== 'string' || !projectId) return null
      const project = await ModManager.getProject(Provider.MODRINTH, projectId)
      return project ? { project, versionId: link.id } : null
    }

    const project = await ModManager.getProject(Provider.MODRINTH, link.id)
    return project ? { project } : null
  }

  static async modrinthCollection(id: string): Promise<ModrinthCollectionImport | null> {
    const collection = await Modrinth.getCollection(id)
    if (!collection) return null

    const projects: IProject[] = []
    for (let index = 0; index < collection.projects.length; index += 100) {
      const batch = await Modrinth.getProjects(collection.projects.slice(index, index + 100))
      if (!batch) throw new Error('Modrinth projects lookup failed')
      for (const project of batch) {
        projects.push(mrProjectToProject(project, project.project_type as ProjectType))
      }
    }

    return { id: collection.id, name: collection.name, projects }
  }

  static async getVersions(
    provider: Provider,
    projectId: string,
    options: { version?: string; loader?: Loader; projectType: ProjectType; modUrl: string }
  ): Promise<IVersion[]> {
    try {
      const { version, projectType, modUrl } = options
      const loader = modpackLoader(options.loader, projectType)

      if (provider == Provider.CURSEFORGE) {
        const files = await CurseForge.getModFiles(Number(projectId), {
          modType: ModTypeClassIds[projectType],
          loader: loader ? loaderToCfLoader(loader) : undefined,
          version
        })

        if (!files) return []

        return sortVersionsByDate(files.map((f) => cfFileToVersion(f, projectType, modUrl)))
      } else if (provider == Provider.MODRINTH) {
        const project = await Modrinth.get(projectId)

        const versions = await Modrinth.versions(projectId, {
          version,
          loader,
          project_type: projectType
        })

        if (!versions) return []

        const isClient = projectType != ProjectType.MOD || modrinthRunsOnClient(project)

        return sortVersionsByDate(
          versions.map((v) =>
            mrVersionToVersion(v, project?.server_side != 'unsupported', projectType, isClient)
          )
        )
      }

      return []
    } catch (error) {
      if (isSourceUnreachable(error)) throw error
      return []
    }
  }

  static async getModrinthPack(
    projectId: string,
    versionId: string
  ): Promise<ModrinthServerPack | null> {
    const [project, version] = await Promise.all([
      Modrinth.get(projectId),
      Modrinth.getVersion(versionId)
    ])

    if (!project || !version || version.project_id !== project.id) return null

    return {
      project: mrProjectToProject(project, ProjectType.MODPACK),
      version: mrVersionToVersion(
        version,
        project.server_side != 'unsupported',
        ProjectType.MODPACK
      )
    }
  }

  static async getChangelog(
    provider: Provider,
    projectId: string,
    versionId: string
  ): Promise<string | null> {
    if (provider == Provider.CURSEFORGE) {
      return CurseForge.getFileChangelog(Number(projectId), Number(versionId))
    }

    if (provider == Provider.MODRINTH) {
      const version = await Modrinth.getVersion(versionId)
      return version?.changelog ?? null
    }

    return null
  }

  static async identifyModpack(filePath: string): Promise<IModpackSource | null> {
    const { matches } = await this.identifyLocalFiles([
      { key: 'modpack', path: filePath, sha1: '', projectType: ProjectType.MODPACK }
    ])
    const match = matches.find((item) => item.key === 'modpack')
    if (!match) return null

    return {
      provider: match.provider,
      projectId: match.project.id,
      versionId: match.version.id,
      versionNumber: match.version.versionNumber || match.version.name,
      title: match.project.title,
      url: match.project.url,
      publishedAt: match.version.datePublished,
      releaseType: match.version.releaseType
    }
  }

  static async projectCategories(
    modrinthIds: string[],
    curseforgeIds: string[]
  ): Promise<Record<string, string[]>> {
    const result: Record<string, string[]> = {}

    const modrinth = [...new Set(modrinthIds)]
    for (const batch of chunk(modrinth, MODRINTH_PROJECT_BATCH)) {
      const projects = await Modrinth.getProjects(batch)
      if (!projects) continue

      const wanted = new Set(batch)
      for (const id of batch) result[`${Provider.MODRINTH}:${id}`] = []
      for (const project of projects) {
        const categories = modrinthCategories(project.categories)
        for (const id of [project.id, project.slug]) {
          if (id && wanted.has(id)) result[`${Provider.MODRINTH}:${id}`] = categories
        }
      }
    }

    const curseforge = [...new Set(curseforgeIds)].filter((id) => /^\d+$/.test(id))
    if (curseforge.length > 0) {
      const mods = await CurseForge.getMods(curseforge.map(Number))
      if (mods) {
        for (const id of curseforge) result[`${Provider.CURSEFORGE}:${id}`] = []
        for (const mod of mods) {
          result[`${Provider.CURSEFORGE}:${mod.id}`] = curseForgeCategories(mod.categories)
        }
      }
    }

    return result
  }

  static async modrinthClientSides(ids: string[]): Promise<Record<string, boolean> | null> {
    const sides: Record<string, boolean> = {}

    for (const batch of chunk([...new Set(ids)], MODRINTH_PROJECT_BATCH)) {
      const projects = await Modrinth.getProjects(batch)
      if (!projects) return null

      for (const project of projects) {
        const runsOnClient = modrinthRunsOnClient(project)
        sides[project.id] = runsOnClient
        if (project.slug) sides[project.slug] = runsOnClient
      }
    }

    return sides
  }

  static catalogPresence(items: PresenceItem[]): Promise<PresenceResult> {
    return catalogPresence(items, {
      modrinthHashes: async (sha1s) => {
        const found = await Modrinth.versionsByHashes(sha1s)
        return found ? new Set(Object.keys(found)) : null
      },
      curseforgeFingerprints: async (fingerprints) => {
        const found = await CurseForge.getFingerprintMatches(fingerprints)
        return found ? new Set(found.map((match) => match.id)) : null
      },
      readFile: (filePath) => readFile(filePath),
      download: downloadCapped
    })
  }

  static async identifyLocalFiles(
    requests: ILocalIdentifyRequest[]
  ): Promise<ILocalIdentifyResult> {
    const matches: ILocalIdentifyMatch[] = []
    const unavailable: Provider[] = []
    const limit = pLimit(FINGERPRINT_CONCURRENCY)
    const modrinthFallbacks = new Map<string, ILocalIdentifyMatch>()
    const finish = (): ILocalIdentifyResult => {
      const matched = new Set(matches.map((match) => match.key))
      for (const [key, match] of modrinthFallbacks) {
        if (!matched.has(key)) matches.push(match)
      }
      return { matches, unavailable }
    }

    const items = await Promise.all(
      requests.map((request) =>
        limit(async () => {
          const known = request.sha1.toLowerCase()
          const sha1 = SHA1_PATTERN.test(known)
            ? known
            : await getSha1(request.path).catch(() => '')
          return { ...request, sha1 }
        })
      )
    )

    const pending = new Map(items.map((item) => [item.key, item]))

    const hashes = [...new Set(items.map((item) => item.sha1).filter(Boolean))]
    const versionsByHash: Record<string, ModrinthVersion> = {}
    let modrinthFailed = false

    for (const batch of chunk(hashes, MODRINTH_HASH_BATCH)) {
      const found = await Modrinth.versionsByHashes(batch)
      if (!found) {
        modrinthFailed = true
        break
      }
      Object.assign(versionsByHash, found)
    }

    if (modrinthFailed) unavailable.push(Provider.MODRINTH)

    const projectIds = [
      ...new Set(Object.values(versionsByHash).map((version) => version.project_id))
    ]
    const projects = new Map<string, ModrinthProject>()
    for (const batch of chunk(projectIds, MODRINTH_PROJECT_BATCH)) {
      for (const project of (await Modrinth.getProjects(batch)) ?? []) {
        projects.set(project.id, project)
      }
    }

    for (const item of items) {
      const version = versionsByHash[item.sha1]
      const project = version ? projects.get(version.project_id) : undefined
      const file = version?.files.find((entry) => entry.hashes.sha1 === item.sha1)
      if (!version || !project || !file) continue

      const isServer = project.server_side != 'unsupported'
      const isClient = item.projectType != ProjectType.MOD || modrinthRunsOnClient(project)
      const mapped = mrVersionToVersion(version, isServer, item.projectType, isClient)

      const match: ILocalIdentifyMatch = {
        key: item.key,
        provider: Provider.MODRINTH,
        loaders: version.loaders ?? [],
        project: mrProjectToProject(project, item.projectType),
        version: {
          ...mapped,
          files: [
            {
              filename: file.filename,
              size: file.size,
              isServer,
              isClient,
              url: file.url,
              sha1: file.hashes.sha1
            }
          ]
        }
      }

      if (item.gameVersion && !(version.game_versions ?? []).includes(item.gameVersion)) {
        modrinthFallbacks.set(item.key, match)
        continue
      }

      matches.push(match)
      pending.delete(item.key)
    }

    if (pending.size === 0) return finish()

    const fingerprints = new Map<string, number>()
    await Promise.all(
      [...pending.values()].map((item) =>
        limit(async () => {
          const fingerprint = await fileCurseForgeFingerprint(item.path).catch(() => null)
          if (fingerprint !== null) fingerprints.set(item.key, fingerprint)
        })
      )
    )

    const found = await CurseForge.getFingerprintMatches([...new Set(fingerprints.values())])
    if (!found) {
      unavailable.push(Provider.CURSEFORGE)
      return finish()
    }

    const byFingerprint = new Map(found.map((match) => [match.id, match]))
    const mods = await CurseForge.getMods([...new Set(found.map((match) => match.modId))])
    if (!mods) {
      unavailable.push(Provider.CURSEFORGE)
      return finish()
    }
    const modById = new Map(mods.map((mod) => [mod.id, mod]))

    for (const item of pending.values()) {
      const fingerprint = fingerprints.get(item.key)
      const match = fingerprint !== undefined ? byFingerprint.get(fingerprint) : undefined
      const mod = match ? modById.get(match.modId) : undefined
      if (!match || !mod) continue
      if (
        modrinthFallbacks.has(item.key) &&
        item.gameVersion &&
        !(match.file.gameVersions ?? []).includes(item.gameVersion)
      ) {
        continue
      }

      const project = cfModToProject(mod)
      matches.push({
        key: item.key,
        provider: Provider.CURSEFORGE,
        loaders: (match.file.gameVersions ?? [])
          .map((entry) => entry.toLowerCase())
          .filter((entry) => CURSEFORGE_LOADER_NAMES.has(entry)),
        project,
        version: cfFileToVersion(match.file, item.projectType, project.url)
      })
    }

    return finish()
  }

  static async getDependencies(
    provider: Provider,
    _projectId: string,
    deps: IVersionDependency[]
  ): Promise<IVersionDependency[] | null> {
    if (provider == Provider.CURSEFORGE) {
      const data = await CurseForge.getMods(deps.map((d) => Number(d.projectId)))
      if (!data) return null

      const dependencies: IVersionDependency[] = []
      for (let index = 0; index < deps.length; index++) {
        const dependency = deps[index]

        const mod = data.find((p) => p.id.toString() == dependency.projectId)

        if (!mod) continue

        if (dependencies.find((d) => d.projectId == dependency.projectId)) continue

        dependency.project = cfModToProject(mod)
        dependencies.push(dependency)
      }

      return dependencies
    } else if (provider == Provider.MODRINTH) {
      const data = await Modrinth.getDependencies(
        deps.map((d) => ({
          project_id: d.projectId,
          version_id: d.versionId,
          dependency_type: d.relationType as DependencyType,
          file_name: ''
        }))
      )
      if (!data) return null

      const dependencies: IVersionDependency[] = []
      for (let index = 0; index < deps.length; index++) {
        const dependency = deps[index]

        const project = data.find((p) => p.id == dependency.projectId)

        if (!project) continue

        if (dependencies.find((d) => d.projectId == dependency.projectId)) continue

        dependency.project = mrProjectToProject(project, project.project_type as ProjectType)
        dependencies.push(dependency)
      }

      return dependencies
    }

    return []
  }
}
