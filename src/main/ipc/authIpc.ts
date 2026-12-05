import { ipcMain } from 'electron'
import type {
  ILittleSkinDeviceCode,
  ILittleSkinProfile,
  ILittleSkinSession,
  IOAuthCancelled,
  IYggdrasilServer,
  LittleSkinSignInResult
} from '@/types/Auth'
import {
  authDiscord,
  authElyBy,
  authLittleSkin,
  authMicrosoft,
  refreshDiscordToken,
  refreshElyByToken,
  authYggdrasil,
  refreshLittleSkinToken,
  refreshMicrosoftToken,
  refreshYggdrasilToken
} from '../services/Auth'
import {
  authenticateLittleSkin,
  exchangeLittleSkinOAuthToken,
  LITTLESKIN_NO_PROFILES,
  LITTLESKIN_OAUTH_CANCELLED,
  littleSkinProfileFromIdToken,
  requestLittleSkinDeviceCode,
  waitForLittleSkinAuthorization,
  type LittleSkinDeviceAuthorization
} from '../services/LittleSkin'
import {
  authenticateYggdrasil,
  normalizeServerRoot,
  resolveYggdrasilServer,
  YGGDRASIL_NO_PROFILES
} from '../services/Yggdrasil'
import { LITTLESKIN_OAUTH_CLIENT_ID } from '@/shared/config'
import {
  OAuthCancelledError,
  startOAuthServer,
  stopOAuthServer,
  type OAuthCallbackProvider,
} from '../utilities/authServer'
import { journal } from '../journal/journal'

let oauthServerPromise:
  | Promise<{
      code: string
      provider: OAuthCallbackProvider
    }>
  | null = null
let oauthServerState: string | null = null
let littleSkinDevice: {
  device: LittleSkinDeviceAuthorization
  controller: AbortController
} | null = null

function cancelLittleSkinDevice() {
  littleSkinDevice?.controller.abort()
  littleSkinDevice = null
}

function isBoundedString(value: unknown, max: number): value is string {
  return typeof value === 'string' && value.length > 0 && value.length <= max
}

function readLittleSkinSession(value: unknown): ILittleSkinSession {
  const { accessToken, clientToken } = (value ?? {}) as Partial<ILittleSkinSession>
  if (!isBoundedString(accessToken, 8192) || !isBoundedString(clientToken, 256)) {
    throw new Error('Invalid LittleSkin session')
  }
  return { accessToken, clientToken }
}

function readLittleSkinProfile(value: unknown): ILittleSkinProfile {
  const { id, name } = (value ?? {}) as Partial<ILittleSkinProfile>
  if (!isBoundedString(id, 64) || !isBoundedString(name, 64)) {
    throw new Error('Invalid LittleSkin profile')
  }
  return { id, name }
}

function readServerRoot(value: unknown): string {
  const root = isBoundedString(value, 512) ? normalizeServerRoot(value) : null
  if (!root) throw new Error('Invalid authentication server')
  return root
}

export function registerAuthIpc() {
  const register = <T extends any[]>(
    channel: string,
    handler: (event: Electron.IpcMainInvokeEvent, ...args: T) => any
  ) => {
    ipcMain.removeHandler(channel)
    ipcMain.handle(channel, handler as any)
  }

  register('auth:microsoft', async (_, code: string, codeVerifier?: string) => {
    if (typeof code !== 'string' || !code) throw new Error('Invalid code')
    if (codeVerifier !== undefined && typeof codeVerifier !== 'string') {
      throw new Error('Invalid codeVerifier')
    }
    const auth = await authMicrosoft(code, codeVerifier)
    return auth
  })

  register('auth:microsoft:refresh', async (_, refreshToken: string, id: string) => {
    if (typeof refreshToken !== 'string' || !refreshToken) throw new Error('Invalid refreshToken')
    if (typeof id !== 'string' || !id) throw new Error('Invalid id')
    const auth = await refreshMicrosoftToken(refreshToken, id)
    return auth
  })

  register('auth:elyby', async (_, code: string) => {
    if (typeof code !== 'string' || !code) throw new Error('Invalid code')
    const auth = await authElyBy(code)
    return auth
  })

  register('auth:elyby:refresh', async (_, refreshToken: string, id: string) => {
    if (typeof refreshToken !== 'string' || !refreshToken) throw new Error('Invalid refreshToken')
    if (typeof id !== 'string' || !id) throw new Error('Invalid id')
    const auth = await refreshElyByToken(refreshToken, id)
    return auth
  })

  register(
    'auth:littleskin',
    async (_, login: string, password: string): Promise<LittleSkinSignInResult> => {
      if (!isBoundedString(login, 256)) throw new Error('Invalid login')
      if (!isBoundedString(password, 1024)) throw new Error('Invalid password')

      const result = await authenticateLittleSkin(login.trim(), password)
      const profile =
        result.selectedProfile ?? (result.profiles.length === 1 ? result.profiles[0] : null)

      if (!profile) {
        if (result.profiles.length === 0) throw new Error(LITTLESKIN_NO_PROFILES)
        return { status: 'chooseProfile', session: result.session, profiles: result.profiles }
      }

      const auth = await authLittleSkin(
        result.session,
        result.selectedProfile ? undefined : profile
      )
      if (!auth) throw new Error('Empty auth response')
      return { status: 'signedIn', auth }
    }
  )

  register('auth:littleskin:profile', async (_, session: unknown, profile: unknown) => {
    const auth = await authLittleSkin(
      readLittleSkinSession(session),
      readLittleSkinProfile(profile)
    )
    if (!auth) throw new Error('Empty auth response')
    return auth
  })

  register('auth:littleskin:oauth:start', async (): Promise<ILittleSkinDeviceCode> => {
    if (!LITTLESKIN_OAUTH_CLIENT_ID) throw new Error('LittleSkin OAuth is not configured')
    cancelLittleSkinDevice()

    const device = await requestLittleSkinDeviceCode(LITTLESKIN_OAUTH_CLIENT_ID)
    littleSkinDevice = { device, controller: new AbortController() }

    return {
      userCode: device.userCode,
      verificationUri: device.verificationUri,
      ...(device.verificationUriComplete
        ? { verificationUriComplete: device.verificationUriComplete }
        : {}),
      expiresIn: device.expiresIn
    }
  })

  register('auth:littleskin:oauth:finish', async () => {
    const pending = littleSkinDevice
    if (!pending) throw new Error(LITTLESKIN_OAUTH_CANCELLED)

    try {
      const tokens = await waitForLittleSkinAuthorization(
        LITTLESKIN_OAUTH_CLIENT_ID,
        pending.device,
        pending.controller.signal
      )
      const profile = littleSkinProfileFromIdToken(tokens.idToken)
      if (!profile) throw new Error(LITTLESKIN_NO_PROFILES)

      const result = await exchangeLittleSkinOAuthToken(tokens.accessToken, profile)
      if (pending.controller.signal.aborted) throw new Error(LITTLESKIN_OAUTH_CANCELLED)

      const auth = await authLittleSkin(
        result.session,
        result.selectedProfile ? undefined : profile
      )
      if (!auth) throw new Error('Empty auth response')
      return auth
    } finally {
      if (littleSkinDevice === pending) littleSkinDevice = null
    }
  })

  register('auth:littleskin:oauth:cancel', () => {
    cancelLittleSkinDevice()
    return true
  })

  register('auth:littleskin:refresh', async (_, refreshToken: string, id: string) => {
    if (typeof refreshToken !== 'string' || !refreshToken) throw new Error('Invalid refreshToken')
    if (typeof id !== 'string' || !id) throw new Error('Invalid id')
    const auth = await refreshLittleSkinToken(refreshToken, id)
    return auth
  })

  register('auth:yggdrasil:resolve', async (_, address: unknown): Promise<IYggdrasilServer> => {
    if (!isBoundedString(address, 2048)) throw new Error('Invalid address')
    return resolveYggdrasilServer(address)
  })

  register(
    'auth:yggdrasil',
    async (
      _,
      server: unknown,
      login: string,
      password: string
    ): Promise<LittleSkinSignInResult> => {
      const root = readServerRoot(server)
      if (!isBoundedString(login, 256)) throw new Error('Invalid login')
      if (!isBoundedString(password, 1024)) throw new Error('Invalid password')

      const result = await authenticateYggdrasil(root, login.trim(), password)
      const profile =
        result.selectedProfile ?? (result.profiles.length === 1 ? result.profiles[0] : null)

      if (!profile) {
        if (result.profiles.length === 0) throw new Error(YGGDRASIL_NO_PROFILES)
        return { status: 'chooseProfile', session: result.session, profiles: result.profiles }
      }

      const auth = await authYggdrasil(
        root,
        result.session,
        result.selectedProfile ? undefined : profile
      )
      if (!auth) throw new Error('Empty auth response')
      return { status: 'signedIn', auth }
    }
  )

  register(
    'auth:yggdrasil:profile',
    async (_, server: unknown, session: unknown, profile: unknown) => {
      const auth = await authYggdrasil(
        readServerRoot(server),
        readLittleSkinSession(session),
        readLittleSkinProfile(profile)
      )
      if (!auth) throw new Error('Empty auth response')
      return auth
    }
  )

  register('auth:yggdrasil:refresh', async (_, refreshToken: string, id: string) => {
    if (typeof refreshToken !== 'string' || !refreshToken) throw new Error('Invalid refreshToken')
    if (typeof id !== 'string' || !id) throw new Error('Invalid id')
    return refreshYggdrasilToken(refreshToken, id)
  })

  register('auth:discord', async (_, code: string) => {
    if (typeof code !== 'string' || !code) throw new Error('Invalid code')
    const auth = await authDiscord(code)
    return auth
  })

  register('auth:discord:refresh', async (_, refreshToken: string, id: string) => {
    if (typeof refreshToken !== 'string' || !refreshToken) throw new Error('Invalid refreshToken')
    if (typeof id !== 'string' || !id) throw new Error('Invalid id')
    const auth = await refreshDiscordToken(refreshToken, id)
    return auth
  })

  register('auth:startServer', async (_, expectedState: string) => {
    if (typeof expectedState !== 'string' || !expectedState) {
      throw new Error('Invalid OAuth state')
    }

    if (!oauthServerPromise || oauthServerState !== expectedState) {
      oauthServerState = expectedState
      oauthServerPromise = startOAuthServer(expectedState).finally(() => {
        if (oauthServerState === expectedState) {
          oauthServerPromise = null
          oauthServerState = null
        }
      })
    }

    try {
      return await oauthServerPromise
    } catch (error) {
      if (!(error instanceof OAuthCancelledError)) throw error
      journal.info('auth', 'OAuth sign-in ended without a callback', { reason: error.message })
      const cancelled: IOAuthCancelled = { cancelled: true, message: error.message }
      return cancelled
    }
  })

  register('auth:stopServer', async () => {
    await stopOAuthServer('OAuth sign-in was cancelled.')
    oauthServerPromise = null
    oauthServerState = null
    return true
  })
}
