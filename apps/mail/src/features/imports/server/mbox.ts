export interface MboxMessage {
  /** The "From …" line above the message, without its line break. */
  separator: string;
  raw: Buffer;
  /** Where the next message starts in the file. */
  end: number;
}

// No Gmail message is larger. A longer one is a broken file, and it is skipped.
const MAX_MESSAGE = 80 * 1024 * 1024;
const START = Buffer.from("From ");
const NEXT = Buffer.from("\nFrom ");
const NEWLINE = 10;
const RETURN = 13;

// "From 1512345678901234567@xxx Wed Mar 19 06:38:02 +0000 2014". Text in a mail can start with
// "From " too, so the line must end like a date and follow an empty line.
const SEPARATOR = /^From \S+ .*\d{1,2}:\d{2}.*\d{4}\s*$/;

function afterEmptyLine(bytes: Buffer, newline: number) {
  const before = bytes[newline - 1] === RETURN ? newline - 2 : newline - 1;
  return before < 0 || bytes[before] === NEWLINE;
}

/** Finds the next message start at or after `from`. -1: none. */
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
  // The file has ">From " where a line of the mail starts with "From ".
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

/**
 * Splits an mbox file into messages while it is read. `start` is where the first chunk sits in the file.
 * Null stands for a piece that is not a message.
 */
export async function* splitMbox(
  chunks: AsyncIterable<Buffer>,
  start = 0,
): AsyncGenerator<MboxMessage | null> {
  let rest: Buffer = Buffer.alloc(0);
  let offset = start;
  let tooLong = false;
  for await (const chunk of chunks) {
    // A separator can be cut in two, so the search starts a little before the new part.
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
