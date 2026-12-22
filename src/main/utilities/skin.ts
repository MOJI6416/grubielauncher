import { IPlayerSkin, ISkinData, ITexture } from '@/types/Skin'
import { LITTLESKIN_YGGDRASIL_URL } from '@/shared/config'
import axios from 'axios'
import { Backend } from '../services/Backend'
import fs from 'fs'
import { PNG } from 'pngjs'
import { blit } from './skinRender'
import { readUnverifiedJwtPayload } from '@/shared/jwtPayload'
import type { IAuth } from '@/types/Account'

export const MAX_SKIN_FILE_BYTES = 512 * 1024
const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])

export interface PngDimensions {
  width: number
  height: number
}

export function readPngHeader(buffer: Buffer): PngDimensions | null {
  if (buffer.length < 24) return null
  if (!buffer.subarray(0, 8).equals(PNG_SIGNATURE)) return null
  if (buffer.toString('ascii', 12, 16) !== 'IHDR') return null

  return {
    width: buffer.readUInt32BE(16),
    height: buffer.readUInt32BE(20)
  }
}

export function isSupportedSkinGeometry(size: PngDimensions | null): boolean {
  if (!size) return false
  if (size.width === 64 && (size.height === 64 || size.height === 32)) return true

  return size.width === size.height * 2 && size.width % 64 === 0 && size.width <= 1024
}

export function assertSkinBuffer(
  buffer: Buffer,
  label: 'skin' | 'cape' = 'skin'
): PngDimensions {
  if (buffer.length > MAX_SKIN_FILE_BYTES) {
    throw new Error(`${label}_file_too_large`)
  }

  const size = readPngHeader(buffer)
  if (!isSupportedSkinGeometry(size)) {
    throw new Error(`${label}_image_unsupported`)
  }

  return size as PngDimensions
}

const CROPPED_CAPE_SIZES = [
  { width: 22, height: 17 },
  { width: 46, height: 22 }
]

export function expandCroppedCape(buffer: Buffer): Buffer | null {
  if (buffer.length > MAX_SKIN_FILE_BYTES) return null

  const size = readPngHeader(buffer)
  if (!size) return null

  const base = CROPPED_CAPE_SIZES.find(
    (entry) =>
      size.width % entry.width === 0 &&
      size.width * entry.height === size.height * entry.width
  )
  if (!base) return null

  const scale = size.width / base.width
  const full = { width: 64 * scale, height: 32 * scale }
  if (!isSupportedSkinGeometry(full)) return null

  const cropped = PNG.sync.read(buffer)
  const cape = new PNG(full)
  PNG.bitblt(cropped, cape, 0, 0, size.width, size.height, 0, 0)

  return PNG.sync.write(cape)
}

async function readPngFile(filePath: string): Promise<PNG> {
  const stats = await fs.promises.stat(filePath)
  if (stats.size > MAX_SKIN_FILE_BYTES) {
    throw new Error('skin_file_too_large')
  }

  const buffer = await fs.promises.readFile(filePath)
  assertSkinBuffer(buffer)

  return PNG.sync.read(buffer)
}

function pngToDataUrl(png: PNG): string {
  return `data:image/png;base64,${PNG.sync.write(png).toString('base64')}`
}

interface IMicrosoftProfileTexture {
  id: string
  state?: string
  url?: string
}

interface IMicrosoftProfile {
  id: string
  name: string
  skins?: IMicrosoftProfileTexture[]
  capes?: IMicrosoftProfileTexture[]
}

function pickActiveTexture(items?: IMicrosoftProfileTexture[]) {
  if (!items?.length) return undefined

  return (
    items.find(item => item.url && item.state?.toUpperCase() === 'ACTIVE') ??
    items.find(item => item.url && item.state?.toUpperCase() === 'EQUIPPED') ??
    items.find(item => item.url)
  )
}

export async function resolveElybySkinUrl(nickname: string): Promise<string> {
  const source = `https://skinsystem.ely.by/skins/${nickname}.png?timestamp=${new Date().getTime()}`

  try {
    const response = await axios.get(source, {
      maxRedirects: 0,
      responseType: 'stream',
      timeout: 15000,
      validateStatus: () => true
    })

    try {
      response.data?.destroy?.()
    } catch {}

    const location = response.headers?.['location']
    if (typeof location !== 'string' || location === '') return source

    const resolved = new URL(location, source)
    if (resolved.protocol === 'http:') resolved.protocol = 'https:'

    return resolved.protocol === 'https:' ? resolved.toString() : source
  } catch {
    return source
  }
}

function isLittleSkinTextureUrl(value: unknown): value is string {
  if (typeof value !== 'string') return false
  try {
    const url = new URL(value)
    return (
      (url.protocol === 'https:' || url.protocol === 'http:') &&
      (url.hostname === 'littleskin.cn' || url.hostname.endsWith('.littleskin.cn'))
    )
  } catch {
    return false
  }
}

function toHttps(value: string): string {
  const url = new URL(value)
  url.protocol = 'https:'
  return url.toString()
}

function isTextureUrl(value: unknown): value is string {
  if (typeof value !== 'string') return false
  try {
    const { protocol } = new URL(value)
    return protocol === 'https:' || protocol === 'http:'
  } catch {
    return false
  }
}

export async function getYggdrasilTextures(
  uuid: string,
  accessToken?: string
): Promise<ISkinData | null> {
  if (!accessToken) return null

  let auth: IAuth
  try {
    auth = readUnverifiedJwtPayload<IAuth>(accessToken)
  } catch {
    return null
  }

  const same = (value?: string) => value?.replace(/-/g, '').toLowerCase()
  const profile = same(auth.auth?.uuid)
  const server = auth.auth?.server
  if (same(auth.uuid) !== same(uuid) || !profile || !/^[0-9a-f]{32}$/.test(profile)) return null
  if (!server || !server.startsWith('https://')) return null

  try {
    const response = await axios.get<IPlayerSkin>(
      `${server}/sessionserver/session/minecraft/profile/${profile}`,
      { timeout: 15000 }
    )
    const texturesProperty = response.data?.properties?.find(
      (property) => property.name === 'textures'
    )
    if (!texturesProperty) return null

    const json: ITexture = JSON.parse(
      Buffer.from(texturesProperty.value, 'base64').toString('utf-8')
    )
    const skin = json?.textures?.SKIN?.url
    const cape = json?.textures?.CAPE?.url
    if (!isTextureUrl(skin)) return null

    return { skin, cape: isTextureUrl(cape) ? cape : undefined }
  } catch {
    return null
  }
}

export async function getLittleSkinTextures(uuid: string): Promise<ISkinData | null> {
  const cleanUuid = uuid?.replace(/-/g, '')
  if (!cleanUuid || !/^[0-9a-fA-F]{32}$/.test(cleanUuid)) return null

  try {
    const response = await axios.get<IPlayerSkin>(
      `${LITTLESKIN_YGGDRASIL_URL}/sessionserver/session/minecraft/profile/${cleanUuid}`,
      { timeout: 15000 }
    )

    const texturesProperty = response.data?.properties?.find(
      (property) => property.name === 'textures'
    )
    if (!texturesProperty) return null

    const json: ITexture = JSON.parse(
      Buffer.from(texturesProperty.value, 'base64').toString('utf-8')
    )
    const skin = json?.textures?.SKIN?.url
    const cape = json?.textures?.CAPE?.url
    if (!isLittleSkinTextureUrl(skin)) return null

    return {
      skin: toHttps(skin),
      cape: isLittleSkinTextureUrl(cape) ? toHttps(cape) : undefined
    }
  } catch {
    return null
  }
}

export async function getSkin(
  type: string,
  uuid: string,
  nickname: string,
  accessToken?: string
): Promise<ISkinData | null> {
  if (type == 'microsoft') {
    const cleanUuid = uuid?.replace(/-/g, '')

    if (accessToken) {
      try {
        const profileResponse = await axios.get<IMicrosoftProfile>(
          'https://api.minecraftservices.com/minecraft/profile',
          {
            headers: {
              Authorization: `Bearer ${accessToken}`
            }
          }
        )

        const activeSkin = pickActiveTexture(profileResponse.data.skins)
        if (activeSkin?.url) {
          return {
            skin: activeSkin.url,
            cape: pickActiveTexture(profileResponse.data.capes)?.url
          }
        }
      } catch {
      }
    }

    try {
      if (!cleanUuid) return null

      const response = await axios.get<IPlayerSkin>(
        `https://sessionserver.mojang.com/session/minecraft/profile/${cleanUuid}?timestamp=${new Date().getTime()}`
      )

      const texturesProperty = response.data.properties.find(
        (property) => property.name === 'textures'
      )

      if (!texturesProperty) return null

      const decode = Buffer.from(texturesProperty.value, 'base64').toString('utf-8')

      const json: ITexture = JSON.parse(decode)

      const skin: string | undefined = json?.textures?.SKIN?.url
      const cape: string | undefined = json?.textures?.CAPE?.url

      if (!skin) return null

      return {
        skin,
        cape
      }
    } catch (err) {
      return null
    }
  } else if (type == 'elyby') {
    return {
      skin: await resolveElybySkinUrl(nickname)
    }
  } else if (type == 'littleskin') {
    return await getLittleSkinTextures(uuid)
  } else if (type == 'yggdrasil') {
    return await getYggdrasilTextures(uuid, accessToken)
  } else if (type == 'discord') {
    if (!accessToken) return null

    const backend = new Backend(accessToken)
    const skin = await backend.getSkin(uuid)
    if (!skin) return null

    return {
      skin: skin.skinUrl,
      cape: skin.capeUrl
    }
  }

  return null
}

export async function renderCharacter(skinPath: string, scale = 4): Promise<string> {
  if (!fs.existsSync(skinPath)) {
    return ''
  }

  try {
    const skin = await readPngFile(skinPath)

    const is64x64 = skin.height === 64

    const width = 16 * scale
    const height = 32 * scale

    const out = new PNG({ width, height })

    blit(skin, 8, 8, 8, 8, out, 4 * scale, 0 * scale, 8 * scale, 8 * scale)
    if (is64x64) {
      blit(skin, 40, 8, 8, 8, out, 4 * scale, 0 * scale, 8 * scale, 8 * scale)
    }

    blit(skin, 20, 20, 8, 12, out, 4 * scale, 8 * scale, 8 * scale, 12 * scale)
    if (is64x64) {
      blit(skin, 20, 36, 8, 12, out, 4 * scale, 8 * scale, 8 * scale, 12 * scale)
    }

    blit(skin, 4, 20, 4, 12, out, 4 * scale, 20 * scale, 4 * scale, 12 * scale)
    if (is64x64) {
      blit(skin, 4, 36, 4, 12, out, 4 * scale, 20 * scale, 4 * scale, 12 * scale)
    }

    if (is64x64) {
      blit(skin, 20, 52, 4, 12, out, 8 * scale, 20 * scale, 4 * scale, 12 * scale)
      blit(skin, 4, 52, 4, 12, out, 8 * scale, 20 * scale, 4 * scale, 12 * scale)
    } else {
      blit(skin, 4, 20, 4, 12, out, 8 * scale, 20 * scale, 4 * scale, 12 * scale)
    }

    blit(skin, 44, 20, 4, 12, out, 0 * scale, 8 * scale, 4 * scale, 12 * scale)
    if (is64x64) {
      blit(skin, 44, 36, 4, 12, out, 0 * scale, 8 * scale, 4 * scale, 12 * scale)
    }

    if (is64x64) {
      blit(skin, 36, 52, 4, 12, out, 12 * scale, 8 * scale, 4 * scale, 12 * scale)
      blit(skin, 52, 52, 4, 12, out, 12 * scale, 8 * scale, 4 * scale, 12 * scale)
    } else {
      blit(skin, 44, 20, 4, 12, out, 12 * scale, 8 * scale, 4 * scale, 12 * scale)
    }

    return pngToDataUrl(out)
  } catch {
    return ''
  }
}

export async function renderCape(capePath: string, scale = 4): Promise<string> {
  if (!fs.existsSync(capePath)) {
    return ''
  }

  try {
    const cape = await readPngFile(capePath)

    const width = 10 * scale
    const height = 16 * scale

    const out = new PNG({ width, height })
    blit(cape, 1, 1, 10, 16, out, 0, 0, 10 * scale, 16 * scale)

    return pngToDataUrl(out)
  } catch {
    return ''
  }
}

export async function detectSkinModel(skinPath: string): Promise<'slim' | 'classic'> {
  if (!fs.existsSync(skinPath)) {
    return 'classic'
  }

  try {
    const img = await readPngFile(skinPath)

    if (img.width <= 54 || img.height <= 31) {
      return 'classic'
    }

    for (let y = 20; y < 32; y++) {
      if (img.data[(y * img.width + 54) * 4 + 3] === 0) {
        return 'slim'
      }
    }

    return 'classic'
  } catch {
    return 'classic'
  }
}
