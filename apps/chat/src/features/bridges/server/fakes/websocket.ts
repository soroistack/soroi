import { createHash } from "node:crypto";
import type { IncomingMessage } from "node:http";
import type { Duplex } from "node:stream";

// Just enough of RFC 6455 for a fake server: text frames up to 64 KB, no fragments.
export function acceptSocket(request: IncomingMessage, socket: Duplex) {
  const key = String(request.headers["sec-websocket-key"]);
  const accept = createHash("sha1")
    .update(`${key}258EAFA5-E914-47DA-95CA-C5AB0DC85B11`)
    .digest("base64");
  socket.write(
    `HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${accept}\r\n\r\n`,
  );
  const listeners: ((text: string) => void)[] = [];
  let pending = Buffer.alloc(0);

  function write(opcode: number, data: Buffer) {
    const head =
      data.length < 126
        ? Buffer.from([0x80 | opcode, data.length])
        : Buffer.from([
            0x80 | opcode,
            126,
            data.length >> 8,
            data.length & 255,
          ]);
    if (!socket.destroyed) socket.write(Buffer.concat([head, data]));
  }

  function read() {
    if (pending.length < 2) return false;
    const opcode = pending[0]! & 15;
    let length = pending[1]! & 127;
    let at = 2;
    if (length === 126) {
      if (pending.length < 4) return false;
      length = pending.readUInt16BE(2);
      at = 4;
    }
    // Browsers and Node always mask what they send.
    if (pending.length < at + 4 + length) return false;
    const mask = pending.subarray(at, at + 4);
    const data = Buffer.from(pending.subarray(at + 4, at + 4 + length));
    for (let index = 0; index < data.length; index++)
      data[index]! ^= mask[index % 4]!;
    pending = pending.subarray(at + 4 + length);
    if (opcode === 8) {
      write(8, data);
      socket.end();
    } else if (opcode === 1)
      for (const listener of listeners) listener(data.toString("utf8"));
    return true;
  }

  socket.on("data", (chunk: Buffer) => {
    pending = Buffer.concat([pending, chunk]);
    while (read());
  });
  socket.on("error", () => undefined);
  return {
    send: (text: string) => write(1, Buffer.from(text)),
    onMessage: (listener: (text: string) => void) => listeners.push(listener),
    close(code: number) {
      write(8, Buffer.from([code >> 8, code & 255]));
      socket.end();
    },
  };
}
