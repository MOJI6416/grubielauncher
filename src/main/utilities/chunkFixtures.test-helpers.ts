/**
 * Builders for synthetic chunks and region files used by the chunk editor
 * tests. Not a test file itself — vitest only picks up `*.test.ts`.
 */
import zlib from "zlib";
import { NBT_TAG } from "./nbt/tags";
import { NbtTag, nbt, writeNbt } from "./nbt/write";
import {
  RegionWriteItem,
  buildRegionFile,
  compressionByte,
} from "./anvilRegion";
import { ChunkCompression } from "@/types/WorldChunks";

export interface FixtureSection {
  y: number;
  blocks?: string[];
  /** Palette index per block (y*256 + z*16 + x); omitted means uniform. */
  data?: number[];
  biomes?: string[];
  /** Biome palette index per 4×4×4 cell (64 entries). */
  biomeData?: number[];
}

export interface FlatChunkOptions {
  x: number;
  z: number;
  status?: string;
  inhabitedTime?: number;
  lastUpdate?: number;
  dataVersion?: number;
  sections?: FixtureSection[];
  blockEntities?: { id: string; x: number; y: number; z: number }[];
  structureStarts?: Record<string, string>;
  structureReferences?: Record<string, number[]>;
  lightOn?: boolean;
}

/** Packs palette indices the way 1.16+ does: entries never straddle a long. */
export function packIndices(indices: number[], bits: number): bigint[] {
  const perLong = Math.floor(64 / bits);
  const longs: bigint[] = [];

  for (let start = 0; start < indices.length; start += perLong) {
    let value = 0n;
    for (
      let slot = 0;
      slot < perLong && start + slot < indices.length;
      slot += 1
    ) {
      value |= BigInt(indices[start + slot]) << BigInt(slot * bits);
    }
    longs.push(BigInt.asIntN(64, value));
  }

  return longs;
}

/** Packs indices the pre-1.16 way: a continuous bit stream across longs. */
export function packIndicesSpanning(indices: number[], bits: number): bigint[] {
  const totalBits = indices.length * bits;
  const longs: bigint[] = new Array(Math.ceil(totalBits / 64)).fill(0n);

  for (let index = 0; index < indices.length; index += 1) {
    const offset = index * bits;
    const longIndex = Math.floor(offset / 64);
    const shift = BigInt(offset % 64);
    const value = BigInt(indices[index]);

    longs[longIndex] |= value << shift;
    if (offset % 64 > 64 - bits) {
      longs[longIndex + 1] |= value >> BigInt(64 - (offset % 64));
    }
  }

  return longs.map((value) => BigInt.asIntN(64, value));
}

export function bitsFor(size: number, minimum: number): number {
  return Math.max(minimum, Math.ceil(Math.log2(Math.max(1, size))));
}

const compounds = (items: Record<string, NbtTag>[]): NbtTag =>
  nbt.list(NBT_TAG.Compound, items.map(nbt.compound));

const strings = (items: string[]): NbtTag =>
  nbt.list(NBT_TAG.String, items.map(nbt.string));

const namedBlocks = (names: string[]): NbtTag =>
  compounds(names.map((name) => ({ Name: nbt.string(name) })));

const entityList = (
  items: { id: string; x: number; y: number; z: number }[],
): NbtTag =>
  compounds(
    items.map(({ id, x, y, z }) => ({
      id: nbt.string(id),
      x: nbt.int(x),
      y: nbt.int(y),
      z: nbt.int(z),
    })),
  );

const mapFields = <Value>(
  values: Record<string, Value>,
  toTag: (value: Value) => NbtTag,
): NbtTag =>
  nbt.compound(
    Object.fromEntries(
      Object.entries(values).map(([name, value]) => [name, toTag(value)]),
    ),
  );

/** A chunk in the 1.18+ layout, uncompressed NBT. */
export function flatChunkNbt(options: FlatChunkOptions): Buffer {
  const sections = (
    options.sections ?? [{ y: 0, blocks: ["minecraft:stone"] }]
  ).map((section) => {
    const blocks = section.blocks ?? ["minecraft:stone"];
    const biomes = section.biomes ?? ["minecraft:plains"];

    return {
      Y: nbt.byte(section.y),
      block_states: nbt.compound({
        palette: namedBlocks(blocks),
        ...(section.data && {
          data: nbt.longs(
            packIndices(section.data, bitsFor(blocks.length, 4)),
          ),
        }),
      }),
      biomes: nbt.compound({
        palette: strings(biomes),
        ...(section.biomeData && {
          data: nbt.longs(
            packIndices(section.biomeData, bitsFor(biomes.length, 1)),
          ),
        }),
      }),
    };
  });

  return writeNbt({
    DataVersion: nbt.int(options.dataVersion ?? 3465),
    xPos: nbt.int(options.x),
    zPos: nbt.int(options.z),
    yPos: nbt.int(-4),
    Status: nbt.string(options.status ?? "minecraft:full"),
    LastUpdate: nbt.long(options.lastUpdate ?? 1000),
    InhabitedTime: nbt.long(options.inhabitedTime ?? 0),
    isLightOn: nbt.byte(options.lightOn === false ? 0 : 1),
    sections: compounds(sections),
    block_entities: entityList(options.blockEntities ?? []),
    Heightmaps: nbt.compound({
      MOTION_BLOCKING: nbt.longs([1n, 2n]),
      WORLD_SURFACE: nbt.longs([3n]),
    }),
    structures: nbt.compound({
      starts: mapFields(options.structureStarts ?? {}, (id) =>
        nbt.compound({ id: nbt.string(id) }),
      ),
      References: mapFields(options.structureReferences ?? {}, (references) =>
        nbt.longs(references.map(BigInt)),
      ),
    }),
  });
}

export interface LevelChunkOptions {
  x: number;
  z: number;
  status?: string;
  inhabitedTime?: number;
  dataVersion?: number;
  entities?: string[];
  tileEntities?: { id: string; x: number; y: number; z: number }[];
  /** Palette-based sections with pre-1.16 (spanning) packing when set. */
  sections?: { y: number; blocks: string[]; data?: number[] }[];
}

/** A chunk in the pre-1.18 `Level` layout, uncompressed NBT. */
export function levelChunkNbt(options: LevelChunkOptions): Buffer {
  const dataVersion = options.dataVersion ?? 2586;
  const spanning = dataVersion < 2529;
  const sectionSpecs = options.sections ?? [
    { y: 0, blocks: ["minecraft:stone"] },
    { y: 1, blocks: ["minecraft:air"] },
  ];

  const pack = spanning ? packIndicesSpanning : packIndices;

  return writeNbt({
    DataVersion: nbt.int(dataVersion),
    Level: nbt.compound({
      xPos: nbt.int(options.x),
      zPos: nbt.int(options.z),
      Status: nbt.string(options.status ?? "full"),
      LastUpdate: nbt.long(42),
      InhabitedTime: nbt.long(options.inhabitedTime ?? 0),
      Sections: compounds(
        sectionSpecs.map((section) => ({
          Y: nbt.byte(section.y),
          Palette: namedBlocks(section.blocks),
          ...(section.data && {
            BlockStates: nbt.longs(
              pack(section.data, bitsFor(section.blocks.length, 4)),
            ),
          }),
        })),
      ),
      Entities: compounds(
        (options.entities ?? []).map((id) => ({ id: nbt.string(id) })),
      ),
      TileEntities: entityList(options.tileEntities ?? []),
      Structures: nbt.compound({
        Starts: nbt.compound({}),
        References: nbt.compound({}),
      }),
    }),
  });
}

/** A pre-1.13 chunk with numeric block ids. */
export function legacyNumericChunkNbt(x: number, z: number): Buffer {
  return writeNbt({
    DataVersion: nbt.int(1343),
    Level: nbt.compound({
      xPos: nbt.int(x),
      zPos: nbt.int(z),
      Sections: compounds([
        { Y: nbt.byte(0), Blocks: nbt.bytes(new Array(4096).fill(1)) },
      ]),
    }),
  });
}

/** An `entities/` region chunk (1.17+). */
export function entityChunkNbt(x: number, z: number, ids: string[]): Buffer {
  return writeNbt({
    DataVersion: nbt.int(3465),
    Position: nbt.ints([x, z]),
    Entities: compounds(ids.map((id) => ({ id: nbt.string(id) }))),
  });
}

/** A `poi/` region chunk with the given number of records. */
export function poiChunkNbt(records: number): Buffer {
  return writeNbt({
    DataVersion: nbt.int(3465),
    Sections: nbt.compound({
      "4": nbt.compound({
        Valid: nbt.byte(1),
        Records: compounds(
          Array.from({ length: records }, (_, index) => ({
            type: nbt.string("minecraft:home"),
            free_tickets: nbt.int(1),
            pos: nbt.ints([index, 64, 0]),
          })),
        ),
      }),
    }),
  });
}

export function heterogeneousChunkNbt(options: {
  x: number;
  z: number;
  palette: (string | { Name: string; Properties: Record<string, string> })[];
  data?: number[];
}): Buffer {
  const { palette, data } = options;

  return writeNbt({
    DataVersion: nbt.int(5023),
    xPos: nbt.int(options.x),
    zPos: nbt.int(options.z),
    Status: nbt.string("minecraft:full"),
    InhabitedTime: nbt.long(0),
    sections: compounds([
      {
        Y: nbt.byte(0),
        block_states: nbt.compound({
          palette: nbt.list(
            NBT_TAG.Compound,
            palette.map((entry) =>
              typeof entry === "string"
                ? nbt.compound({ "": nbt.string(entry) })
                : nbt.compound({
                    Name: nbt.string(entry.Name),
                    Properties: mapFields(entry.Properties, nbt.string),
                  }),
            ),
          ),
          ...(data && {
            data: nbt.longs(packIndices(data, bitsFor(palette.length, 4))),
          }),
        }),
        biomes: nbt.compound({ palette: strings(["minecraft:plains"]) }),
      },
    ]),
  });
}

function packNibbles(values: number[]): number[] {
  const bytes = new Array<number>(Math.ceil(values.length / 2)).fill(0);
  values.forEach((value, index) => {
    bytes[index >> 1] |= (value & 15) << ((index & 1) * 4);
  });
  return bytes;
}

export interface LegacyAnvilSection {
  y: number;
  ids: number[];
  data?: number[];
}

export function legacyAnvilChunkNbt(options: {
  x: number;
  z: number;
  sections: LegacyAnvilSection[];
  biomes?: number[];
  terrainPopulated?: boolean;
  dataVersion?: number;
}): Buffer {
  const hasAdd = options.sections.some((section) =>
    section.ids.some((id) => id > 255),
  );
  const { biomes, dataVersion } = options;

  return writeNbt({
    ...(dataVersion && { DataVersion: nbt.int(dataVersion) }),
    Level: nbt.compound({
      xPos: nbt.int(options.x),
      zPos: nbt.int(options.z),
      LastUpdate: nbt.long(10),
      InhabitedTime: nbt.long(0),
      TerrainPopulated: nbt.byte(options.terrainPopulated === false ? 0 : 1),
      Sections: compounds(
        options.sections.map((section) => ({
          Y: nbt.byte(section.y),
          Blocks: nbt.bytes(section.ids),
          Data: nbt.bytes(
            packNibbles(section.data ?? new Array(4096).fill(0)),
          ),
          ...(hasAdd && {
            Add: nbt.bytes(packNibbles(section.ids.map((id) => id >> 8))),
          }),
        })),
      ),
      ...(biomes && {
        Biomes: biomes.length === 1024 ? nbt.ints(biomes) : nbt.bytes(biomes),
      }),
      Entities: compounds([]),
      TileEntities: compounds([]),
    }),
  });
}

export function mcRegionChunkNbt(options: {
  x: number;
  z: number;
  column: (x: number, z: number, y: number) => number;
  terrainPopulated?: boolean;
}): Buffer {
  const ids = new Array<number>(32768);
  for (let x = 0; x < 16; x += 1) {
    for (let z = 0; z < 16; z += 1) {
      for (let y = 0; y < 128; y += 1) {
        ids[(x << 11) | (z << 7) | y] = options.column(x, z, y);
      }
    }
  }

  return writeNbt({
    Level: nbt.compound({
      xPos: nbt.int(options.x),
      zPos: nbt.int(options.z),
      LastUpdate: nbt.long(5),
      TerrainPopulated: nbt.byte(options.terrainPopulated === false ? 0 : 1),
      Blocks: nbt.bytes(ids),
      Data: nbt.bytes(new Array(16384).fill(0)),
      Entities: compounds([{ id: nbt.string("Pig") }]),
      TileEntities: entityList([
        { id: "Chest", x: options.x * 16, y: 64, z: options.z * 16 },
      ]),
    }),
  });
}

export function levelDat(options: {
  version?: number;
  forgeBlocks?: Record<string, number>;
  forgeItemData?: Record<string, number>;
}): Buffer {
  const { version, forgeBlocks, forgeItemData } = options;
  const registry = (ids: Record<string, number>) =>
    compounds(
      Object.entries(ids).map(([name, id]) => ({
        K: nbt.string(name),
        V: nbt.int(id),
      })),
    );

  return zlib.gzipSync(
    writeNbt({
      Data: nbt.compound({
        LevelName: nbt.string("World"),
        ...(version && { version: nbt.int(version) }),
      }),
      ...((forgeBlocks || forgeItemData) && {
        FML: nbt.compound({
          ...(forgeBlocks && {
            Registries: nbt.compound({
              "minecraft:blocks": nbt.compound({ ids: registry(forgeBlocks) }),
            }),
          }),
          ...(forgeItemData && { ItemData: registry(forgeItemData) }),
        }),
      }),
    }),
  );
}

export function lz4Stream(data: Buffer, blockSize = 65536): Buffer {
  const header = (method: number, compressed: number, original: number) => {
    const bytes = Buffer.alloc(21);
    bytes.write("LZ4Block", 0, "latin1");
    bytes[8] = method | 6;
    bytes.writeInt32LE(compressed, 9);
    bytes.writeInt32LE(original, 13);
    return bytes;
  };

  const parts: Buffer[] = [];
  for (let start = 0; start < data.length; start += blockSize) {
    const literals = data.subarray(start, start + blockSize);
    const lengthBytes: number[] = [];
    let token = literals.length;
    if (token >= 15) {
      let rest = token - 15;
      token = 15;
      while (rest >= 255) {
        lengthBytes.push(255);
        rest -= 255;
      }
      lengthBytes.push(rest);
    }
    const block = Buffer.concat([
      Buffer.from([token << 4, ...lengthBytes]),
      literals,
    ]);
    parts.push(header(0x20, block.length, literals.length), block);
  }
  parts.push(header(0x10, 0, 0));

  return Buffer.concat(parts);
}

export function compressNbt(
  nbt: Buffer,
  kind: ChunkCompression = "zlib",
): Buffer {
  if (kind === "zlib") return zlib.deflateSync(nbt);
  if (kind === "gzip") return zlib.gzipSync(nbt);
  if (kind === "lz4") return lz4Stream(nbt);
  return nbt;
}

export interface RegionChunkSpec {
  index: number;
  nbt: Buffer;
  compression?: ChunkCompression;
  /** Overrides the compression byte, e.g. 4 for LZ4. */
  rawCompressionByte?: number;
  /** Uses these bytes as the payload instead of compressing `nbt`. */
  rawData?: Buffer;
  timestamp?: number;
}

export function regionFile(chunks: RegionChunkSpec[]): Buffer {
  const items: RegionWriteItem[] = chunks.map((spec) => {
    const kind = spec.compression ?? "zlib";
    return {
      index: spec.index,
      timestamp: spec.timestamp ?? 1_700_000_000,
      compressionByte: spec.rawCompressionByte ?? compressionByte(kind),
      data: spec.rawData ?? compressNbt(spec.nbt, kind),
    };
  });

  return buildRegionFile(items).file;
}

export function localIndex(x: number, z: number): number {
  return ((z & 31) << 5) | (x & 31);
}

/** Palette indices for a full section where every column is the same stack. */
export function columnStack(
  stack: (x: number, z: number, y: number) => number,
): number[] {
  const data = new Array<number>(4096);
  for (let y = 0; y < 16; y += 1) {
    for (let z = 0; z < 16; z += 1) {
      for (let x = 0; x < 16; x += 1) {
        data[(y << 8) | (z << 4) | x] = stack(x, z, y);
      }
    }
  }
  return data;
}
