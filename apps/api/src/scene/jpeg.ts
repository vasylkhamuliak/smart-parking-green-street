/**
 * Keeps only the parts of a JPEG that draw the picture, so no metadata (camera, place, time,
 * embedded thumbnails or appended files) is ever stored.
 */
const SOI = 0xd8;
const EOI = 0xd9;
const SOS = 0xda;
/** Huffman tables, quantization tables and the restart interval. */
const TABLES = new Set([0xc4, 0xdb, 0xdd]);
/** Baseline, extended and progressive frames: what browsers write and read. */
const FRAMES = new Set([0xc0, 0xc1, 0xc2]);

export interface Jpeg {
  data: Buffer<ArrayBuffer>;
  width: number;
  height: number;
}

/** The offset of the marker that ends the compressed data which starts at `from`. */
function scanEnd(input: Buffer, from: number): number {
  for (let i = from; i + 1 < input.length; i++) {
    const next = input[i + 1]!;
    // A stuffed zero, a restart marker and a fill byte belong to the data.
    if (input[i] === 0xff && next !== 0x00 && next !== 0xff && !(next >= 0xd0 && next <= 0xd7)) return i;
  }
  return -1;
}

/** Undefined when the input is not a whole JPEG. */
export function cleanJpeg(input: Buffer): Jpeg | undefined {
  if (input[0] !== 0xff || input[1] !== SOI) return undefined;
  const parts = [input.subarray(0, 2)];
  let size: { width: number; height: number } | undefined;
  let scanned = false;
  let at = 2;
  while (at + 1 < input.length) {
    if (input[at] !== 0xff) return undefined;
    const marker = input[at + 1]!;
    if (marker === 0xff) {
      at += 1;
      continue;
    }
    if (marker === EOI) {
      if (!size || !scanned) return undefined;
      parts.push(input.subarray(at, at + 2));
      return { data: Buffer.concat(parts), ...size };
    }
    if (at + 4 > input.length) return undefined;
    const length = input.readUInt16BE(at + 2);
    let end = at + 2 + length;
    if (length < 2 || end > input.length) return undefined;
    if (FRAMES.has(marker)) {
      if (size || length < 8) return undefined;
      size = { height: input.readUInt16BE(at + 5), width: input.readUInt16BE(at + 7) };
      if (!size.width || !size.height) return undefined;
    } else if (marker === SOS) {
      end = scanEnd(input, end);
      if (end < 0) return undefined;
      scanned = true;
    } else if (!TABLES.has(marker)) {
      // Application data and comments are dropped; anything else is not a picture we accept.
      if ((marker >= 0xe0 && marker <= 0xef) || marker === 0xfe) {
        at = end;
        continue;
      }
      return undefined;
    }
    parts.push(input.subarray(at, end));
    at = end;
  }
  return undefined;
}
