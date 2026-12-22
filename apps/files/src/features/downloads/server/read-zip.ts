import { crc32, inflateRawSync } from "node:zlib";

export type ReadEntry = { path: string; method: number; data: Buffer };

// Test-only: reads a zip through its central directory, like unzip does, and checks every CRC.
export function readZip(zip: Buffer): ReadEntry[] {
  let end = zip.length - 22;
  while (end >= 0 && zip.readUInt32LE(end) !== 0x06054b50) end--;
  if (end < 0) throw new Error("No end record");
  let count = zip.readUInt16LE(end + 10);
  let offset = zip.readUInt32LE(end + 16);
  if (offset === 0xffffffff || count === 0xffff) {
    const record = Number(zip.readBigUInt64LE(end - 20 + 8));
    count = Number(zip.readBigUInt64LE(record + 32));
    offset = Number(zip.readBigUInt64LE(record + 48));
  }
  const entries: ReadEntry[] = [];
  for (let index = 0; index < count; index++) {
    if (zip.readUInt32LE(offset) !== 0x02014b50)
      throw new Error("Bad central header");
    const flags = zip.readUInt16LE(offset + 8);
    const method = zip.readUInt16LE(offset + 10);
    const crc = zip.readUInt32LE(offset + 16);
    let compressed = zip.readUInt32LE(offset + 20);
    let size = zip.readUInt32LE(offset + 24);
    const nameLength = zip.readUInt16LE(offset + 28);
    const extraLength = zip.readUInt16LE(offset + 30);
    const commentLength = zip.readUInt16LE(offset + 32);
    let local = zip.readUInt32LE(offset + 42);
    const path = zip.toString("utf8", offset + 46, offset + 46 + nameLength);
    let cursor = offset + 46 + nameLength;
    const extraEnd = cursor + extraLength;
    while (cursor < extraEnd) {
      const id = zip.readUInt16LE(cursor);
      const length = zip.readUInt16LE(cursor + 2);
      if (id === 0x0001) {
        let field = cursor + 4;
        const next = () => {
          const value = Number(zip.readBigUInt64LE(field));
          field += 8;
          return value;
        };
        if (size === 0xffffffff) size = next();
        if (compressed === 0xffffffff) compressed = next();
        if (local === 0xffffffff) local = next();
      }
      cursor += 4 + length;
    }
    if (!(flags & 0x0800)) throw new Error("Name is not marked UTF-8");
    if (zip.readUInt32LE(local) !== 0x04034b50)
      throw new Error("Bad local header");
    const start =
      local + 30 + zip.readUInt16LE(local + 26) + zip.readUInt16LE(local + 28);
    const raw = zip.subarray(start, start + compressed);
    const data = method === 8 ? inflateRawSync(raw) : Buffer.from(raw);
    if (data.length !== size) throw new Error(`Wrong size for ${path}`);
    if (crc32(data) !== crc) throw new Error(`Wrong CRC for ${path}`);
    entries.push({ path, method, data });
    offset = extraEnd + commentLength;
  }
  return entries;
}
