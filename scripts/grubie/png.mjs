import { deflateSync, inflateSync, crc32 } from "node:zlib";

const SIGNATURE = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
const CHANNELS = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 };

function unfilter(raw, width, height, bytes, stride) {
  const out = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y += 1) {
    const filter = raw[y * (stride + 1)];
    for (let x = 0; x < stride; x += 1) {
      const value = raw[y * (stride + 1) + 1 + x];
      const left = x >= bytes ? out[y * stride + x - bytes] : 0;
      const up = y > 0 ? out[(y - 1) * stride + x] : 0;
      const corner = x >= bytes && y > 0 ? out[(y - 1) * stride + x - bytes] : 0;
      let guess = 0;
      if (filter === 1) guess = left;
      else if (filter === 2) guess = up;
      else if (filter === 3) guess = (left + up) >> 1;
      else if (filter === 4) {
        const base = left + up - corner;
        const [a, b, c] = [left, up, corner].map((side) => Math.abs(base - side));
        guess = a <= b && a <= c ? left : b <= c ? up : corner;
      }
      out[y * stride + x] = (value + guess) & 255;
    }
  }
  return out;
}

export function decodePng(file) {
  let offset = 8;
  let header = null;
  let palette = null;
  let alpha = null;
  const chunks = [];
  while (offset < file.length) {
    const length = file.readUInt32BE(offset);
    const type = file.toString("latin1", offset + 4, offset + 8);
    const data = file.subarray(offset + 8, offset + 8 + length);
    if (type === "IHDR") {
      header = {
        width: data.readUInt32BE(0),
        height: data.readUInt32BE(4),
        depth: data[8],
        color: data[9],
        interlace: data[12],
      };
    } else if (type === "PLTE") palette = data;
    else if (type === "tRNS") alpha = data;
    else if (type === "IDAT") chunks.push(data);
    offset += 12 + length;
  }
  const { width, height, depth, color, interlace } = header;
  if (interlace || depth > 8) throw new Error("Unsupported PNG");

  const channels = CHANNELS[color];
  const stride = Math.ceil((width * channels * depth) / 8);
  const bytes = Math.max(1, (channels * depth) >> 3);
  const raw = unfilter(inflateSync(Buffer.concat(chunks)), width, height, bytes, stride);
  const pixels = Buffer.alloc(width * height * 4);
  const scale = color === 3 ? 1 : 255 / (2 ** depth - 1);
  const sample = (y, index) => {
    if (depth === 8) return raw[y * stride + index];
    const bit = index * depth;
    const shift = 8 - depth - (bit % 8);
    return ((raw[y * stride + (bit >> 3)] >> shift) & (2 ** depth - 1)) * scale;
  };
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const at = (y * width + x) * 4;
      const values = Array.from({ length: channels }, (_, index) => sample(y, x * channels + index));
      if (color === 3) {
        palette.copy(pixels, at, values[0] * 3, values[0] * 3 + 3);
        pixels[at + 3] = alpha?.[values[0]] ?? 255;
      } else if (channels <= 2) {
        pixels.fill(values[0], at, at + 3);
        pixels[at + 3] = values[1] ?? 255;
      } else {
        pixels.set(values.slice(0, 3), at);
        pixels[at + 3] = values[3] ?? 255;
      }
    }
  }
  return { width, height, pixels };
}

function chunk(type, data) {
  const body = Buffer.concat([Buffer.from(type, "latin1"), data]);
  const out = Buffer.alloc(body.length + 8);
  out.writeUInt32BE(data.length, 0);
  body.copy(out, 4);
  out.writeUInt32BE(crc32(body), body.length + 4);
  return out;
}

export function encodePng({ width, height, pixels }) {
  const colors = new Map();
  for (let index = 0; index < pixels.length; index += 4) {
    const key = pixels[index + 3] === 0 ? 0 : pixels.readUInt32BE(index);
    if (!colors.has(key)) colors.set(key, colors.size);
  }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = 8;
  const indexed = colors.size <= 256;
  header[9] = indexed ? 3 : 6;
  const bytes = indexed ? 1 : 4;
  const raw = Buffer.alloc((width * bytes + 1) * height);
  for (let y = 0; y < height; y += 1) {
    const row = y * (width * bytes + 1) + 1;
    if (!indexed) {
      pixels.copy(raw, row, y * width * 4, (y + 1) * width * 4);
      continue;
    }
    for (let x = 0; x < width; x += 1) {
      const at = (y * width + x) * 4;
      raw[row + x] = colors.get(pixels[at + 3] === 0 ? 0 : pixels.readUInt32BE(at));
    }
  }
  const tables = [];
  if (indexed) {
    const palette = Buffer.alloc(colors.size * 3);
    const alpha = Buffer.alloc(colors.size);
    for (const [key, index] of colors) {
      palette.writeUIntBE(key >>> 8, index * 3, 3);
      alpha[index] = key & 255;
    }
    tables.push(chunk("PLTE", palette), chunk("tRNS", alpha));
  }
  return Buffer.concat([
    SIGNATURE,
    chunk("IHDR", header),
    ...tables,
    chunk("IDAT", deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}
