export interface MboxMessage {
  separator: string;
  raw: Buffer;
  end: number;
}

const MAX_MESSAGE = 80 * 1024 * 1024;
const START = Buffer.from("From ");
const NEXT = Buffer.from("\nFrom ");
const NEWLINE = 10;
const RETURN = 13;

const SEPARATOR = /^From \S+ .*\d{1,2}:\d{2}.*\d{4}\s*$/;

function afterEmptyLine(bytes: Buffer, newline: number) {
  const before = bytes[newline - 1] === RETURN ? newline - 2 : newline - 1;
  return before < 0 || bytes[before] === NEWLINE;
}

function findStart(bytes: Buffer, from: number) {
  for (
    let at = bytes.indexOf(NEXT, from);
    at !== -1;
    at = bytes.indexOf(NEXT, at + 1)
  ) {
    const lineEnd = bytes.indexOf(NEWLINE, at + 1);
    if (lineEnd === -1) return -1;
    if (
      afterEmptyLine(bytes, at) &&
      SEPARATOR.test(bytes.toString("latin1", at + 1, lineEnd))
    )
      return at + 1;
  }
  return -1;
}

function readMessage(bytes: Buffer, end: number): MboxMessage | null {
  const lineEnd = bytes.indexOf(NEWLINE);
  if (lineEnd === -1 || !bytes.subarray(0, START.length).equals(START))
    return null;
  let raw = bytes.subarray(lineEnd + 1);
  if (raw.includes(">From "))
    raw = Buffer.from(
      raw.toString("latin1").replace(/^>(>*From )/gm, "$1"),
      "latin1",
    );
  return {
    separator: bytes.toString("latin1", 0, lineEnd).trimEnd(),
    raw: Buffer.from(raw),
    end,
  };
}

export async function* splitMbox(
  chunks: AsyncIterable<Buffer>,
  start = 0,
): AsyncGenerator<MboxMessage | null> {
  let rest: Buffer = Buffer.alloc(0);
  let offset = start;
  let tooLong = false;
  for await (const chunk of chunks) {
    let from = Math.max(0, rest.length - 1000);
    rest = Buffer.concat([rest, chunk]);
    for (
      let at = findStart(rest, from);
      at !== -1;
      at = findStart(rest, from)
    ) {
      offset += at;
      yield tooLong ? null : readMessage(rest.subarray(0, at), offset);
      tooLong = false;
      rest = rest.subarray(at);
      from = 0;
    }
    if (rest.length > MAX_MESSAGE) {
      tooLong = true;
      const kept = Buffer.from(rest.subarray(-1000));
      offset += rest.length - kept.length;
      rest = kept;
    }
  }
  if (rest.toString("latin1").trim() !== "")
    yield tooLong ? null : readMessage(rest, offset + rest.length);
}
