import { Readable, Transform } from "node:stream";
import { pipeline } from "node:stream";
import { crc32, createDeflateRaw } from "node:zlib";

export type ZipEntry =
  | { kind: "folder"; path: string; date: Date }
  | {
      kind: "file";
      path: string;
      date: Date;
      size: number;
      // Store the bytes as they are. Deflate gains nothing on JPEG, video or zip files.
      store: boolean;
      open: () => Promise<ReadableStream<Uint8Array>>;
    };

const MAX32 = 0xffffffff;
// Above this, a deflated entry could pass 4 GB, so the entry gets ZIP64 sizes.
const ZIP64_ENTRY = 0xf0000000;
// Bit 3: sizes and CRC follow the data. Bit 11: names are UTF-8.
const FLAGS = 0x0808;

function dosDateTime(date: Date) {
  const year = Math.max(1980, date.getFullYear());
  return {
    time:
      (date.getHours() << 11) |
      (date.getMinutes() << 5) |
      Math.floor(date.getSeconds() / 2),
    date: ((year - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate(),
  };
}

// The "UT" extra field: the modified time in UTC, which unzip tools prefer over the DOS time.
function unixTime(date: Date) {
  const field = Buffer.alloc(9);
  field.writeUInt16LE(0x5455, 0);
  field.writeUInt16LE(5, 2);
  field.writeUInt8(1, 4);
  field.writeUInt32LE(Math.max(0, Math.floor(date.getTime() / 1000)), 5);
  return field;
}

function zip64Field(values: number[]) {
  const field = Buffer.alloc(4 + values.length * 8);
  field.writeUInt16LE(0x0001, 0);
  field.writeUInt16LE(values.length * 8, 2);
  values.forEach((value, index) =>
    field.writeBigUInt64LE(BigInt(value), 4 + index * 8),
  );
  return field;
}

type Written = {
  name: Buffer;
  folder: boolean;
  method: number;
  zip64: boolean;
  dos: { time: number; date: number };
  date: Date;
  crc: number;
  compressed: number;
  size: number;
  offset: number;
};

function localHeader(entry: Written) {
  const extra = Buffer.concat([
    unixTime(entry.date),
    ...(entry.zip64 ? [zip64Field([0, 0])] : []),
  ]);
  const header = Buffer.alloc(30);
  header.writeUInt32LE(0x04034b50, 0);
  header.writeUInt16LE(entry.zip64 ? 45 : 20, 4);
  header.writeUInt16LE(FLAGS, 6);
  header.writeUInt16LE(entry.method, 8);
  header.writeUInt16LE(entry.dos.time, 10);
  header.writeUInt16LE(entry.dos.date, 12);
  header.writeUInt32LE(0, 14);
  header.writeUInt32LE(entry.zip64 ? MAX32 : 0, 18);
  header.writeUInt32LE(entry.zip64 ? MAX32 : 0, 22);
  header.writeUInt16LE(entry.name.length, 26);
  header.writeUInt16LE(extra.length, 28);
  return Buffer.concat([header, entry.name, extra]);
}

function dataDescriptor(entry: Written) {
  if (entry.zip64) {
    const descriptor = Buffer.alloc(24);
    descriptor.writeUInt32LE(0x08074b50, 0);
    descriptor.writeUInt32LE(entry.crc, 4);
    descriptor.writeBigUInt64LE(BigInt(entry.compressed), 8);
    descriptor.writeBigUInt64LE(BigInt(entry.size), 16);
    return descriptor;
  }
  const descriptor = Buffer.alloc(16);
  descriptor.writeUInt32LE(0x08074b50, 0);
  descriptor.writeUInt32LE(entry.crc, 4);
  descriptor.writeUInt32LE(entry.compressed, 8);
  descriptor.writeUInt32LE(entry.size, 12);
  return descriptor;
}

function centralHeader(entry: Written) {
  const bigOffset = entry.offset >= MAX32;
  const wide = [
    ...(entry.zip64 ? [entry.size, entry.compressed] : []),
    ...(bigOffset ? [entry.offset] : []),
  ];
  const extra = Buffer.concat([
    unixTime(entry.date),
    ...(wide.length > 0 ? [zip64Field(wide)] : []),
  ]);
  const header = Buffer.alloc(46);
  header.writeUInt32LE(0x02014b50, 0);
  // Made by Unix, so the external attributes below are file modes.
  header.writeUInt16LE((3 << 8) | 45, 4);
  header.writeUInt16LE(wide.length > 0 ? 45 : 20, 6);
  header.writeUInt16LE(FLAGS, 8);
  header.writeUInt16LE(entry.method, 10);
  header.writeUInt16LE(entry.dos.time, 12);
  header.writeUInt16LE(entry.dos.date, 14);
  header.writeUInt32LE(entry.crc, 16);
  header.writeUInt32LE(entry.zip64 ? MAX32 : entry.compressed, 20);
  header.writeUInt32LE(entry.zip64 ? MAX32 : entry.size, 24);
  header.writeUInt16LE(entry.name.length, 28);
  header.writeUInt16LE(extra.length, 30);
  header.writeUInt16LE(0, 32);
  header.writeUInt16LE(0, 34);
  header.writeUInt16LE(0, 36);
  const mode = entry.folder ? 0o40755 : 0o100644;
  header.writeUInt32LE(((mode << 16) | (entry.folder ? 0x10 : 0)) >>> 0, 38);
  header.writeUInt32LE(bigOffset ? MAX32 : entry.offset, 42);
  return Buffer.concat([header, entry.name, extra]);
}

function endRecords(count: number, size: number, offset: number) {
  const parts: Buffer[] = [];
  if (count >= 0xffff || size >= MAX32 || offset >= MAX32) {
    const record = Buffer.alloc(56);
    record.writeUInt32LE(0x06064b50, 0);
    record.writeBigUInt64LE(44n, 4);
    record.writeUInt16LE((3 << 8) | 45, 12);
    record.writeUInt16LE(45, 14);
    record.writeBigUInt64LE(BigInt(count), 24);
    record.writeBigUInt64LE(BigInt(count), 32);
    record.writeBigUInt64LE(BigInt(size), 40);
    record.writeBigUInt64LE(BigInt(offset), 48);
    const locator = Buffer.alloc(20);
    locator.writeUInt32LE(0x07064b50, 0);
    locator.writeBigUInt64LE(BigInt(offset + size), 8);
    locator.writeUInt32LE(1, 16);
    parts.push(record, locator);
  }
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(Math.min(count, 0xffff), 8);
  end.writeUInt16LE(Math.min(count, 0xffff), 10);
  end.writeUInt32LE(Math.min(size, MAX32), 12);
  end.writeUInt32LE(Math.min(offset, MAX32), 16);
  parts.push(end);
  return parts;
}

async function* entryData(
  body: ReadableStream<Uint8Array>,
  store: boolean,
  entry: Written,
) {
  const source = Readable.fromWeb(
    body as import("node:stream/web").ReadableStream,
  );
  if (store) {
    for await (const chunk of source as AsyncIterable<Buffer>) {
      entry.crc = crc32(chunk, entry.crc);
      entry.size += chunk.length;
      entry.compressed += chunk.length;
      yield chunk;
    }
    return;
  }
  const tap = new Transform({
    transform(chunk: Buffer, _encoding, done) {
      entry.crc = crc32(chunk, entry.crc);
      entry.size += chunk.length;
      done(null, chunk);
    },
  });
  // An error in any step destroys the deflate stream, which ends the loop with that error.
  const deflate = pipeline(source, tap, createDeflateRaw(), () => {});
  for await (const chunk of deflate as AsyncIterable<Buffer>) {
    entry.compressed += chunk.length;
    yield chunk;
  }
}

async function* zipParts(
  entries: Iterable<ZipEntry> | AsyncIterable<ZipEntry>,
) {
  const written: Written[] = [];
  let offset = 0;
  for await (const item of entries) {
    let body: ReadableStream<Uint8Array> | null = null;
    if (item.kind === "file") {
      try {
        body = await item.open();
      } catch (error) {
        // A missing object costs one file, not the whole download.
        console.error(`Zip skipped ${item.path}`, error);
        continue;
      }
    }
    const folder = item.kind === "folder";
    const store = folder || item.store || item.size >= ZIP64_ENTRY;
    const entry: Written = {
      name: Buffer.from(folder ? `${item.path}/` : item.path, "utf8"),
      folder,
      method: store ? 0 : 8,
      zip64: !folder && item.size >= ZIP64_ENTRY,
      dos: dosDateTime(item.date),
      date: item.date,
      crc: 0,
      compressed: 0,
      size: 0,
      offset,
    };
    const header = localHeader(entry);
    offset += header.length;
    yield header;
    if (body) {
      for await (const chunk of entryData(body, store, entry)) yield chunk;
      offset += entry.compressed;
    }
    const descriptor = dataDescriptor(entry);
    offset += descriptor.length;
    yield descriptor;
    written.push(entry);
  }
  let size = 0;
  for (const entry of written) {
    const header = centralHeader(entry);
    size += header.length;
    yield header;
  }
  for (const part of endRecords(written.length, size, offset)) yield part;
}

/**
 * A zip of the entries, written while the client reads it. It holds one chunk of one file at a
 * time, plus about 100 bytes per entry for the central directory at the end.
 */
export function zipStream(
  entries: Iterable<ZipEntry> | AsyncIterable<ZipEntry>,
): ReadableStream<Uint8Array> {
  return Readable.toWeb(
    Readable.from(zipParts(entries), { objectMode: false }),
  ) as ReadableStream<Uint8Array>;
}

const STORED_EXTENSIONS = new Set(
  "zip gz tgz bz2 xz zst 7z rar jar apk dmg jpg jpeg png gif webp avif heic heif mp4 m4v mov mkv webm avi mp3 m4a aac ogg opus flac pdf docx xlsx pptx odt ods odp epub woff woff2".split(
    " ",
  ),
);

/** True for types that are already compressed, so deflate would only cost time. */
export function storedAsIs(name: string, mime: string) {
  const dot = name.lastIndexOf(".");
  if (dot > 0 && STORED_EXTENSIONS.has(name.slice(dot + 1).toLowerCase()))
    return true;
  if (/^(image\/(bmp|svg\+xml|tiff)|audio\/(x-)?wav)$/.test(mime)) return false;
  return (
    /^(image|video|audio)\//.test(mime) ||
    /zip|compressed|gzip|bzip|xz|zstd|rar|openxmlformats|opendocument|woff/.test(
      mime,
    ) ||
    mime === "application/pdf"
  );
}
