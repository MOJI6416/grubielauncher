import axios, { type AxiosResponse } from 'axios'
import { randomUUID } from 'crypto'
import type { ILittleSkinProfile, ILittleSkinSession, IYggdrasilServer } from '@/types/Auth'
import { logAxiosError } from '../utilities/axiosLog'

export const YGGDRASIL_INVALID_ADDRESS = 'yggdrasil_invalid_address'
export const YGGDRASIL_NOT_A_SERVER = 'yggdrasil_not_a_server'
export const YGGDRASIL_UNREACHABLE = 'yggdrasil_unreachable'
export const YGGDRASIL_INSECURE = 'yggdrasil_insecure'
export const YGGDRASIL_USE_LITTLESKIN = 'yggdrasil_use_littleskin'
export const YGGDRASIL_USE_ELYBY = 'yggdrasil_use_elyby'
export const YGGDRASIL_UNSUPPORTED = 'yggdrasil_unsupported'
export const YGGDRASIL_INVALID_CREDENTIALS = 'yggdrasil_invalid_credentials'
export const YGGDRASIL_NO_PROFILES = 'yggdrasil_no_profiles'

const DND_PREFIX = 'authlib-injector:yggdrasil-server:'
const ALI_HEADER = 'x-authlib-injector-api-location'
const REQUEST_TIMEOUT_MS = 15000
const MAX_METADATA_BYTES = 1024 * 1024
const MAX_ADDRESS_LENGTH = 512

const DEDICATED: { hosts: string[]; error: string }[] = [
  { hosts: ['littleskin.cn', 'littlesk.in'], error: YGGDRASIL_USE_LITTLESKIN },
  { hosts: ['ely.by'], error: YGGDRASIL_USE_ELYBY },
  {
    hosts: ['grubielauncher.com', 'mojang.com', 'minecraft.net', 'minecraftservices.com'],
    error: YGGDRASIL_UNSUPPORTED
  }
]

interface AuthenticateResponse {
  accessToken?: unknown
  clientToken?: unknown
  selectedProfile?: unknown
  availableProfiles?: unknown
}

export interface YggdrasilAuthentication {
  session: ILittleSkinSession
  selectedProfile: ILittleSkinProfile | null
  profiles: ILittleSkinProfile[]
}

export function toYggdrasilProfile(value: unknown): ILittleSkinProfile | null {
  if (!value || typeof value !== 'object') return null
  const { id, name } = value as { id?: unknown; name?: unknown }
  if (typeof id !== 'string' || !/^[0-9a-fA-F-]{32,36}$/.test(id)) return null
  if (typeof name !== 'string' || !name) return null
  return { id, name }
}

export function toYggdrasilAuthentication(
  data: AuthenticateResponse | undefined,
  fallbackClientToken?: string
): YggdrasilAuthentication {
  if (typeof data?.accessToken !== 'string' || !data.accessToken) {
    throw new Error('Server returned no access token')
  }

  const clientToken =
    typeof data.clientToken === 'string' && data.clientToken
      ? data.clientToken
      : fallbackClientToken
  if (!clientToken) throw new Error('Server returned no client token')

  const profiles = Array.isArray(data.availableProfiles)
    ? data.availableProfiles
        .map(toYggdrasilProfile)
        .filter((profile): profile is ILittleSkinProfile => profile !== null)
    : []

  return {
    session: { accessToken: data.accessToken, clientToken },
    selectedProfile: toYggdrasilProfile(data.selectedProfile),
    profiles
  }
}

export function safeAuthError(prefix: string, label: string, error: unknown): Error {
  const status = axios.isAxiosError(error) ? error.response?.status : undefined
  const code = axios.isAxiosError(error) ? error.code : undefined
  const safe = new Error(
    status
      ? `${prefix}: Request failed with status code ${status}`
      : `${prefix}: ${code || (error instanceof Error ? error.message : 'unknown error')}`
  )
  logAxiosError(label, safe, 'service:auth')
  return safe
}

export function isForbiddenOperation(error: unknown): boolean {
  return (
    axios.isAxiosError(error) &&
    error.response?.status === 403 &&
    (error.response.data as { error?: unknown } | undefined)?.error ===
      'ForbiddenOperationException'
  )
}

export function normalizeServerRoot(value: string): string | null {
  let url: URL
  try {
    url = new URL(value)
  } catch {
    return null
  }
  if (url.protocol !== 'https:' || url.username || url.password) return null
  if (!url.hostname.includes('.') && !url.hostname.startsWith('[')) return null
  return `https://${url.host.toLowerCase()}${url.pathname.replace(/\/+$/, '')}`
}

export function parseServerAddress(input: string): string | null {
  let value = input.trim()
  if (!value || value.length > MAX_ADDRESS_LENGTH * 3) return null

  if (value.toLowerCase().startsWith(DND_PREFIX)) {
    try {
      value = decodeURIComponent(value.slice(DND_PREFIX.length)).trim()
    } catch {
      return null
    }
  }

  if (/^http:\/\//i.test(value)) value = `https://${value.slice(7)}`
  else if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(value)) value = `https://${value}`

  let url: URL
  try {
    url = new URL(value)
  } catch {
    return null
  }
  if (url.protocol !== 'https:' || url.username || url.password) return null
  url.hash = ''
  const result = url.toString()
  return result.length <= MAX_ADDRESS_LENGTH ? result : null
}

function dedicatedError(root: string): string | null {
  const host = new URL(root).hostname
  const match = DEDICATED.find(({ hosts }) =>
    hosts.some((dedicated) => host === dedicated || host.endsWith(`.${dedicated}`))
  )
  return match?.error ?? null
}

function finalUrl(response: AxiosResponse, fallback: string): string {
  const responseUrl = (response.request as { res?: { responseUrl?: unknown } } | undefined)?.res
    ?.responseUrl
  return typeof responseUrl === 'string' && responseUrl ? responseUrl : fallback
}

async function fetchAddress(url: string): Promise<AxiosResponse> {
  try {
    return await axios.get(url, {
      timeout: REQUEST_TIMEOUT_MS,
      maxContentLength: MAX_METADATA_BYTES,
      responseType: 'json',
      headers: { Accept: 'application/json' },
      validateStatus: (status) => status >= 200 && status < 300
    })
  } catch (error) {
    if (axios.isAxiosError(error) && error.response) {
      throw new Error(YGGDRASIL_NOT_A_SERVER)
    }
    safeAuthError('Authentication server is unreachable', 'Yggdrasil server error', error)
    throw new Error(YGGDRASIL_UNREACHABLE)
  }
}

function readMetadata(data: unknown): Record<string, unknown> | null {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return null
  const { signaturePublickey } = data as { signaturePublickey?: unknown }
  return typeof signaturePublickey === 'string' && signaturePublickey
    ? (data as Record<string, unknown>)
    : null
}

function readLink(links: unknown, key: string): string | undefined {
  const value = (links as Record<string, unknown> | undefined)?.[key]
  return typeof value === 'string' && /^https?:\/\//i.test(value) ? value : undefined
}

export async function resolveYggdrasilServer(input: string): Promise<IYggdrasilServer> {
  const entered = parseServerAddress(input)
  if (!entered) throw new Error(YGGDRASIL_INVALID_ADDRESS)

  let address = entered
  let response = await fetchAddress(address)

  const ali = response.headers?.[ALI_HEADER]
  if (typeof ali === 'string' && ali.trim()) {
    let located: string
    try {
      located = new URL(ali.trim(), finalUrl(response, address)).toString()
    } catch {
      throw new Error(YGGDRASIL_NOT_A_SERVER)
    }
    if (normalizeServerRoot(located) !== normalizeServerRoot(finalUrl(response, address))) {
      address = located
      response = await fetchAddress(address)
    }
  }

  const metadata = readMetadata(response.data)
  if (!metadata) throw new Error(YGGDRASIL_NOT_A_SERVER)

  const root = normalizeServerRoot(finalUrl(response, address))
  if (!root) throw new Error(YGGDRASIL_INSECURE)

  const dedicated = dedicatedError(root)
  if (dedicated) throw new Error(dedicated)

  const meta = (metadata.meta ?? {}) as Record<string, unknown>
  const serverName =
    typeof meta.serverName === 'string' && meta.serverName.trim()
      ? meta.serverName.trim().slice(0, 64)
      : new URL(root).host

  const homepage = readLink(meta.links, 'homepage')
  const register = readLink(meta.links, 'register')

  return {
    url: root,
    name: serverName,
    nonEmailLogin: meta['feature.non_email_login'] === true,
    ...(homepage ? { homepage } : {}),
    ...(register ? { register } : {})
  }
}

export async function authenticateYggdrasil(
  server: string,
  login: string,
  password: string
): Promise<YggdrasilAuthentication> {
  const root = normalizeServerRoot(server)
  if (!root) throw new Error(YGGDRASIL_INVALID_ADDRESS)
  const clientToken = randomUUID().replace(/-/g, '')

  try {
    const response = await axios.post<AuthenticateResponse>(
      `${root}/authserver/authenticate`,
      {
        agent: { name: 'Minecraft', version: 1 },
        username: login,
        password,
        clientToken,
        requestUser: false
      },
      { timeout: REQUEST_TIMEOUT_MS, maxRedirects: 0 }
    )

    return toYggdrasilAuthentication(response.data, clientToken)
  } catch (error) {
    if (isForbiddenOperation(error)) throw new Error(YGGDRASIL_INVALID_CREDENTIALS)
    throw safeAuthError('Server sign-in failed', 'Yggdrasil sign-in error', error)
  }
}
