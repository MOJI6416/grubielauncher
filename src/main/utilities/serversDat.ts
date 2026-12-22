import { IServer } from '@/types/ServersList'
import { toNbtSafeText } from '@/shared/nbtText'
import fs from 'fs-extra'
import path from 'path'
import { randomUUID } from 'crypto'
import { deserialize } from './nbt/read'
import { NBT_TAG } from './nbt/tags'
import { fitsNbtText } from './nbt/text'
import { nbt, writeNbt, type NbtTag } from './nbt/write'

export class ServersDatParseError extends Error {
  constructor(filePath: string, cause: unknown) {
    super(`Failed to parse servers.dat: ${filePath}`)
    this.name = 'ServersDatParseError'
    this.cause = cause
  }
}

function normalizeByteFlag(value: unknown): number | null {
  return value === 0 || value === 1 ? value : null
}

function serverTag(server: IServer): NbtTag {
  const icon = toNbtSafeText(server.icon || '')
  const fields: Record<string, NbtTag> = {
    name: nbt.string(toNbtSafeText(server.name)),
    ip: nbt.string(toNbtSafeText(server.ip)),
    icon: nbt.string(fitsNbtText(icon) ? icon : '')
  }

  const acceptTextures = normalizeByteFlag(server.acceptTextures)
  if (acceptTextures !== null) fields.acceptTextures = nbt.byte(acceptTextures)

  const hidden = normalizeByteFlag(server.hidden)
  if (hidden !== null) fields.hidden = nbt.byte(hidden)

  return nbt.compound(fields)
}

export async function writeNBT(servers: IServer[], filePath: string) {
  const buffer = writeNbt({
    servers: nbt.list(NBT_TAG.Compound, servers.map(serverTag))
  })
  const tmpPath = `${filePath}.${randomUUID()}.tmp`

  await fs.ensureDir(path.dirname(filePath))

  try {
    await fs.writeFile(tmpPath, buffer)
    await fs.rename(tmpPath, filePath)
  } catch (err) {
    await fs.remove(tmpPath).catch(() => {})
    throw err
  }
}

export async function readNBT(filePath: string) {
  if (!(await fs.pathExists(filePath))) return []

  let readed: { servers?: IServer[] }
  try {
    const fileData = await fs.readFile(filePath)
    readed = await deserialize(new Uint8Array(fileData))
  } catch (err) {
    console.error(`Error reading NBT file:`, err)
    throw new ServersDatParseError(filePath, err)
  }

  if (!Array.isArray(readed?.servers)) return []

  return readed.servers.map((s) => ({
    name: s.name,
    ip: s.ip,
    icon: s.icon,
    acceptTextures: normalizeByteFlag(s.acceptTextures),
    hidden: normalizeByteFlag(s.hidden)
  }))
}
