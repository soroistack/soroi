import { Readable } from "node:stream";
import { createInflateRaw } from "node:zlib";

const END_OF_DIRECTORY = 0x06054b50;
const DIRECTORY_ENTRY = 0x02014b50;
const STORED = 0;

export type ReadLines = (name: string) => AsyncIterable<string[]>;

function entries(zip: Buffer) {
  let end = zip.length - 22;
  while (end >= 0 && zip.readUInt32LE(end) !== END_OF_DIRECTORY) end--;
  if (end < 0) throw new Error("The timetable is not a zip file.");
  const found = new Map<string, { data: Buffer; method: number }>();
  let at = zip.readUInt32LE(end + 16);
  for (let left = zip.readUInt16LE(end + 10); left > 0; left--) {
    if (zip.readUInt32LE(at) !== DIRECTORY_ENTRY)
      throw new Error("The timetable zip is broken.");
    const method = zip.readUInt16LE(at + 10);
    const size = zip.readUInt32LE(at + 20);
    const nameLength = zip.readUInt16LE(at + 28);
    const header = zip.readUInt32LE(at + 42);
    const name = zip.toString("utf8", at + 46, at + 46 + nameLength);
    const start =
      header +
      30 +
      zip.readUInt16LE(header + 26) +
      zip.readUInt16LE(header + 28);
    found.set(name, { data: zip.subarray(start, start + size), method });
    at +=
      46 + nameLength + zip.readUInt16LE(at + 30) + zip.readUInt16LE(at + 32);
  }
  return found;
}

export function zipReader(zip: Buffer): ReadLines {
  const files = entries(zip);
  return async function* (name) {
    const entry = files.get(name);
    if (!entry) return;
    const raw = Readable.from([entry.data]);
    const text = entry.method === STORED ? raw : raw.pipe(createInflateRaw());
    const decoder = new TextDecoder();
    let rest = "";
    for await (const chunk of text) {
      const lines = (rest + decoder.decode(chunk, { stream: true })).split(
        "\n",
      );
      rest = lines.pop()!;
      yield lines;
    }
    if (rest) yield [rest];
  };
}
