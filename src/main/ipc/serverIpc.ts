import { pingServer, type ServerPingResult } from '../utilities/serverPing'
import { ILocalAccount } from '@/types/Account'
import { IVersionConf } from '@/types/IVersion'
import {
  IServerConf,
  IServerSettings,
  ServerRunResult,
  ServerRunStatePayload,
  ServerRunStatus
} from '@/types/Server'
import {
  ServerGame,
  getServerRunStatus,
  hasRunningServers,
  listRunningServers,
  sendServerCommand,
  startServer,
  stopAllServers,
  stopServer
} from '../game/Server'
import {
  getServerSettings,
  getServersOfVersions,
  readServerRunOptions,
  replaceXmxParameter,
  setServerAikarFlags,
  updateServerProperty
} from '../utilities/serverManager'
import { readNBT, writeNBT } from '../utilities/serversDat'
import { noteServersWritten } from '../game/sharedSettings/sync'
import { IServer } from '@/types/ServersList'
import { LOADERS, Loader } from '@/types/Loader'
import { Server } from '../services/Server'
import { compareServers } from '../utilities/serverList'
import { check, handleSafe } from '../utilities/ipc'
import { tryBeginInstallOperation } from './installLock'
import { resumeDownloads } from '../utilities/downloader'
import {
  VERSION_INSTALL_CANCELLED,
  VersionInstallOptions
} from '@/types/InstallationProgress'
import { assertReadablePath, assertWritablePath } from '../utilities/safePath'
import { isPortAvailable } from '../utilities/portCheck'
import { getLanAddress } from '../utilities/lanAddress'
import { Modrinth } from '../services/Modrinth'
import { serverAdmins } from '../serverAdmin'
import { mainWindow } from '../windows/mainWindow'
import type {
  ServerAdminAction,
  ServerAdminEvent,
  ServerAdminResult,
  ServerAdminSnapshot
} from '@/types/ServerAdmin'
import { emptyServerAdminSnapshot } from '@/types/ServerAdmin'
import { ModManager } from '../services/ModManager'
import { sanitizeServerQuery } from '@/shared/modrinthServers'
import type {
  ModrinthServerImage,
  ModrinthServerPack,
  ModrinthServerPage,
  ModrinthServerQuery
} from '@/types/ModrinthServers'

const isPath = check.nonEmptyString(4096)
const isConf = check.object()
const isOptionalConf = check.optional(check.object())
const isServerList = check.arrayOf(check.object(), 5000)
const isLoader = check.oneOf(...LOADERS)
const isModrinthId = check.pattern(/^[A-Za-z0-9]{1,64}$/, 64)

const ADMIN_PLAYER = /^[A-Za-z0-9_.]{1,16}$/
const ADMIN_RULE = /^[A-Za-z0-9_:.]{1,64}$/

function readAdminAction(value: Record<string, unknown>): ServerAdminAction | null {
  const name = typeof value.name === 'string' && ADMIN_PLAYER.test(value.name) ? value.name : null
  const text = (key: string) =>
    typeof value[key] === 'string' ? (value[key] as string).slice(0, 200) : undefined

  switch (value.type) {
    case 'kick':
      return name ? { type: 'kick', name, message: text('message') } : null
    case 'ban':
      return name ? { type: 'ban', name, reason: text('reason') } : null
    case 'pardon':
    case 'op':
    case 'deop':
    case 'allowlistAdd':
    case 'allowlistRemove':
      return name ? { type: value.type, name } : null
    case 'allowlistEnabled':
      return typeof value.enabled === 'boolean'
        ? { type: 'allowlistEnabled', enabled: value.enabled }
        : null
    case 'gamerule':
      if (typeof value.key !== 'string' || !ADMIN_RULE.test(value.key)) return null
      if (typeof value.value === 'boolean') {
        return { type: 'gamerule', key: value.key, value: value.value }
      }
      if (typeof value.value === 'number' && Number.isSafeInteger(value.value)) {
        return { type: 'gamerule', key: value.key, value: value.value }
      }
      return null
    default:
      return null
  }
}

let adminEventsRegistered = false

function registerServerAdminEvents() {
  if (adminEventsRegistered) return
  adminEventsRegistered = true

  serverAdmins.on('event', (event: ServerAdminEvent) => {
    if (!mainWindow || mainWindow.isDestroyed() || mainWindow.webContents.isDestroyed()) return
    try {
      mainWindow.webContents.send('serverAdmin:event', event)
    } catch {}
  })
}

export function registerServerIpc() {
  registerServerAdminEvents()

  handleSafe<ServerAdminSnapshot, [string]>(
    'serverAdmin:snapshot',
    (serverPath) => emptyServerAdminSnapshot(serverPath ?? ''),
    [isPath],
    async (_, serverPath) => {
      assertReadablePath(serverPath, 'serverAdmin:snapshot')
      return serverAdmins.snapshot(serverPath)
    }
  )

  handleSafe<ServerAdminSnapshot, [string, boolean?]>(
    'serverAdmin:refresh',
    (serverPath) => emptyServerAdminSnapshot(serverPath ?? ''),
    [isPath, check.optional(check.boolean())],
    async (_, serverPath, gamerules) => {
      assertReadablePath(serverPath, 'serverAdmin:refresh')
      return await serverAdmins.refresh(serverPath, gamerules === true)
    }
  )

  handleSafe<ServerAdminResult, [string, Record<string, unknown>]>(
    'serverAdmin:perform',
    { ok: false, error: 'server_admin_failed' },
    [isPath, check.object(8)],
    async (_, serverPath, rawAction) => {
      assertWritablePath(serverPath, 'serverAdmin:perform')
      const action = readAdminAction(rawAction)
      if (!action) return { ok: false, error: 'invalid_action' }
      return await serverAdmins.perform(serverPath, action)
    }
  )

  handleSafe<
    { success: boolean; error?: string; cancelled?: boolean },
    [
      ILocalAccount | undefined,
      number,
      string,
      string,
      IServerConf,
      IVersionConf?,
      Pick<VersionInstallOptions, 'keepProgressOpen' | 'plan'>?
    ]
  >(
    'server:install',
    { success: false, error: 'Server installation failed.' },
    [
      isOptionalConf,
      check.number(),
      isPath,
      isPath,
      isConf,
      isOptionalConf,
      isOptionalConf
    ],
    async (
      _,
      account,
      downloadLimit,
      versionPath,
      serverPath,
      conf,
      versionConf,
      options
    ) => {
      assertWritablePath(versionPath, 'server:install')
      assertWritablePath(serverPath, 'server:install')

      let installer: ServerGame | null = null
      const lock = tryBeginInstallOperation(() => installer?.cancel())

      if (!lock) {
        return {
          success: false,
          error: 'Another installation operation is already running.'
        }
      }

      resumeDownloads()

      try {
        installer = new ServerGame(
          account,
          downloadLimit,
          versionPath,
          serverPath,
          conf,
          versionConf
        )

        await installer.install({ ...options, signal: lock.controller.signal })
        return { success: true }
      } catch (error) {
        if (
          lock.controller.signal.aborted ||
          (error instanceof Error && error.message === 'AbortError')
        ) {
          return {
            success: false,
            cancelled: true,
            error: VERSION_INSTALL_CANCELLED
          }
        }

        console.error('[server:install] failed:', error)
        return {
          success: false,
          error: error instanceof Error ? error.message : String(error)
        }
      } finally {
        resumeDownloads()
        lock.end()
      }
    }
  )

  handleSafe<any[], [IVersionConf[]]>(
    'servers:versions',
    [],
    [check.arrayOf(check.object(), 5000)],
    async (_, versions) => {
      return await getServersOfVersions(versions)
    }
  )

  handleSafe<boolean, [IServer[], string]>(
    'servers:write',
    false,
    [isServerList, isPath],
    async (_, data, p) => {
      assertWritablePath(p, 'servers:write')
      await readNBT(p)
      await writeNBT(data, p)
      await noteServersWritten(p).catch(() => undefined)
      return true
    }
  )

  handleSafe<any[], [string, Loader]>(
    'servers:get',
    [],
    [check.nonEmptyString(64), isLoader],
    async (_, version, loader) => {
      return await Server.get(version, loader)
    }
  )

  handleSafe<IServerSettings | null, [string]>(
    'server:getSettings',
    null,
    [isPath],
    async (_, filePath) => {
      assertReadablePath(filePath, 'server:getSettings')
      return await getServerSettings(filePath)
    }
  )

  handleSafe<
    { memory: number | null; aikarFlags: boolean | null },
    [string]
  >(
    'server:runOptions',
    { memory: null, aikarFlags: null },
    [isPath],
    async (_, serverPath) => {
      assertReadablePath(serverPath, 'server:runOptions')
      return await readServerRunOptions(serverPath)
    }
  )

  handleSafe<ServerRunStatePayload[], []>('server:running', [], [], () =>
    listRunningServers()
  )

  handleSafe<boolean, []>('server:stopAll', false, [], async () => {
    await stopAllServers()
    return !hasRunningServers()
  })

  handleSafe<ServerRunResult, [string]>(
    'server:start',
    { ok: false, error: 'server_start_failed' },
    [isPath],
    async (_, serverPath) => {
      assertWritablePath(serverPath, 'server:start')
      return await startServer(serverPath)
    }
  )

  handleSafe<ServerRunResult, [string, boolean?]>(
    'server:stop',
    { ok: false, error: 'server_stop_failed' },
    [isPath, check.optional(check.boolean())],
    async (_, serverPath, force) => {
      assertWritablePath(serverPath, 'server:stop')
      return await stopServer(serverPath, force === true)
    }
  )

  handleSafe<ServerRunResult, [string, string]>(
    'server:command',
    { ok: false, error: 'server_command_failed' },
    [isPath, check.nonEmptyString(512)],
    async (_, serverPath, command) => {
      assertWritablePath(serverPath, 'server:command')
      return await sendServerCommand(serverPath, command)
    }
  )

  handleSafe<string | null, []>('server:lanAddress', null, [], () =>
    getLanAddress()
  )

  handleSafe<ServerRunStatus, [string]>(
    'server:runStatus',
    { serverPath: '', state: 'stopped', pid: null, startedAt: null, log: [] },
    [isPath],
    async (_, serverPath) => {
      assertReadablePath(serverPath, 'server:runStatus')
      return await getServerRunStatus(serverPath)
    }
  )

  handleSafe<boolean, [number]>(
    'server:isPortAvailable',
    true,
    [check.integer()],
    async (_, port: number) => await isPortAvailable(port)
  )

  handleSafe<boolean, [string, number]>(
    'server:editXmx',
    false,
    [isPath, check.number()],
    async (_, serverPath, memory) => {
      assertWritablePath(serverPath, 'server:editXmx')
      return await replaceXmxParameter(serverPath, `${memory}M`)
    }
  )

  handleSafe<boolean, [string, boolean]>(
    'server:setAikar',
    false,
    [isPath, check.boolean()],
    async (_, serverPath, enabled) => {
      assertWritablePath(serverPath, 'server:setAikar')
      return await setServerAikarFlags(serverPath, enabled)
    }
  )

  handleSafe<boolean, [string, IServerSettings]>(
    'server:updateProperties',
    false,
    [isPath, isConf],
    async (_, filePath, settings) => {
      assertWritablePath(filePath, 'server:updateProperties')
      await updateServerProperty(filePath, settings)
      return true
    }
  )

  handleSafe<IServer[], [string]>(
    'servers:read',
    [],
    [isPath],
    async (_, p) => {
      assertReadablePath(p, 'servers:read')
      return await readNBT(p)
    }
  )

  handleSafe<ServerPingResult, [string]>(
    'servers:ping',
    { online: false },
    [check.nonEmptyString(512)],
    async (_, address) => {
      return await pingServer(address)
    }
  )

  handleSafe<ModrinthServerPage, [ModrinthServerQuery]>(
    'servers:discover',
    (query) => ({
      servers: [],
      total: 0,
      nextOffset: query?.offset ?? 0,
      error: true
    }),
    [check.object(16)],
    async (_, rawQuery) => {
      const query = sanitizeServerQuery(rawQuery)
      const page = await Modrinth.searchServers(query)
      return page ?? { servers: [], total: 0, nextOffset: query.offset, error: true }
    }
  )

  handleSafe<ModrinthServerImage[] | null, [string]>(
    'servers:discoverGallery',
    null,
    [isModrinthId],
    async (_, projectId) => await Modrinth.getServerGallery(projectId)
  )

  handleSafe<ModrinthServerPack | null, [string, string]>(
    'servers:discoverPack',
    null,
    [isModrinthId, isModrinthId],
    async (_, projectId, versionId) => await ModManager.getModrinthPack(projectId, versionId)
  )

  handleSafe<boolean, [IServer[], IServer[]]>(
    'servers:compare',
    false,
    [isServerList, isServerList],
    (_, servers1, servers2) => {
      return compareServers(servers1, servers2)
    }
  )
}
