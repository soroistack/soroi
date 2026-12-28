import { crc32, deflateSync, inflateRawSync } from "node:zlib";
import type { MemberColorId } from "@soroi/suite/member-colors";
import glyphs from "~/features/bridges/server/avatar-glyphs.json";
import { env } from "~/platform/env";

// People in Chat have initials on their colour. Slack and Discord need a public image of it.
const SIZE = 128;
const GLYPH_HEIGHT = 72;

// The light colours of memberTint in @soroi/ui: background and text.
const COLORS: Record<MemberColorId, [number, number]> = {
  rose: [0xffdcde, 0x7d353e],
  orange: [0xffe1cc, 0x783e0b],
  amber: [0xf6e6c7, 0x694a00],
  lime: [0xdfeece, 0x405a13],
  green: [0xd1f1db, 0x0e5f36],
  teal: [0xc7f2ee, 0x00605c],
  sky: [0xcaeeff, 0x00587c],
  indigo: [0xdbe8ff, 0x384c86],
  violet: [0xece2ff, 0x59417e],
  pink: [0xfeddf1, 0x733761],
};

export function avatarUrl(name: string, color?: MemberColorId | null) {
  const words = name.split(/[\s._-]+/).filter(Boolean);
  const initials = (
    [...(words[0] ?? "?")][0]! + ([...(words[1] ?? "")][0] ?? "")
  ).toUpperCase();
  return `${env.BASE_URL}/api/avatars/${color ?? "sky"}/${encodeURIComponent(initials)}`;
}

function chunk(type: string, data: Buffer) {
  const body = Buffer.concat([Buffer.from(type, "latin1"), data]);
  const result = Buffer.alloc(body.length + 8);
  result.writeUInt32BE(data.length, 0);
  body.copy(result, 4);
  result.writeUInt32BE(crc32(body), body.length + 4);
  return result;
}

// avatar-glyphs.json has each letter as its width and a deflated 8-bit mask, 72 pixels high.
function drawAvatar(color: MemberColorId, initials: string) {
  const letters = [...initials].slice(0, 2).map((letter) => {
    const known = letter in glyphs ? letter : "?";
    const [width, mask] = glyphs[known as keyof typeof glyphs] as [
      number,
      string,
    ];
    return { width, mask: inflateRawSync(Buffer.from(mask, "base64")) };
  });
  const [back, front] = COLORS[color];
  // One palette index per pixel, from the background to the text colour.
  const rows = Buffer.alloc((SIZE + 1) * SIZE);
  const total = letters.reduce((sum, letter) => sum + letter.width, 0);
  let left = Math.round((SIZE - total) / 2);
  for (const { width, mask } of letters) {
    for (let y = 0; y < GLYPH_HEIGHT; y++)
      for (let x = 0; x < width; x++)
        if (left + x >= 0 && left + x < SIZE)
          rows[(y + 28) * (SIZE + 1) + left + x + 1] = mask[y * width + x]!;
    left += width;
  }
  const palette = Buffer.alloc(256 * 3);
  for (let step = 0; step < 256; step++)
    for (let part = 0; part < 3; part++) {
      const shift = 16 - part * 8;
      const from = (back >> shift) & 255;
      const to = (front >> shift) & 255;
      palette[step * 3 + part] = Math.round(from + ((to - from) * step) / 255);
    }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(SIZE, 0);
  header.writeUInt32BE(SIZE, 4);
  header.set([8, 3], 8);
  return Buffer.concat([
    Buffer.from("89504e470d0a1a0a", "hex"),
    chunk("IHDR", header),
    chunk("PLTE", palette),
    chunk("IDAT", deflateSync(rows)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

/** GET /api/avatars/:color/:initials, public. It shows nothing but the colour and the letters in its address. */
export function serveAvatar(color: string, initials: string) {
  if (!Object.hasOwn(COLORS, color))
    return new Response("Not found.", { status: 404 });
  return new Response(drawAvatar(color as MemberColorId, initials), {
    headers: {
      "Content-Type": "image/png",
      "Cache-Control": "public, max-age=604800",
    },
  });
}
