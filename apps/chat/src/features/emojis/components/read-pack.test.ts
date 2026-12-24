import { strToU8, zipSync } from "fflate";
import { describe, expect, it } from "vitest";
import {
  MAX_PACK_IMAGES,
  readPack,
} from "~/features/emojis/components/read-pack";
import { MAX_EMOJI_SIZE } from "~/features/emojis/emoji-name";

const png = Uint8Array.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13,
]);

const zipOf = (files: Record<string, Uint8Array>) =>
  new File([zipSync(files) as Uint8Array<ArrayBuffer>], "pack.zip");

describe("add many", () => {
  it("takes loose images and a zip, and names them from the file names", async () => {
    const pack = await readPack([
      new File([png], "Happy Cat.png"),
      zipOf({
        "../../etc/Party Parrot.png": png,
        "__MACOSX/._x.png": png,
        "LICENSE.txt": strToU8("CC0"),
        "fake.png": strToU8("<svg onload=alert(1)>"),
      }),
    ]);
    expect(pack.items.map(({ file, name }) => ({ file, name }))).toEqual([
      { file: "Happy Cat.png", name: "happy_cat" },
      { file: "Party Parrot.png", name: "party_parrot" },
    ]);
    expect(pack.skipped).toEqual([
      { file: "LICENSE.txt", reason: "not a PNG, GIF or WebP" },
      { file: "fake.png", reason: "not a PNG, GIF or WebP" },
    ]);
  });

  it("never unpacks more than the limits, also when the zip lies about sizes", async () => {
    const bomb = zipSync({ "bomb.png": new Uint8Array(50 * 1024 * 1024) });
    expect(
      (await readPack([new File([bomb as Uint8Array<ArrayBuffer>], "a.zip")]))
        .skipped,
    ).toEqual([{ file: "bomb.png", reason: "bigger than 256 KB" }]);

    const content = new Uint8Array(1024 * 1024);
    content.set(png);
    const lying = zipSync({ "lie.png": content });
    const view = new DataView(lying.buffer, lying.byteOffset, lying.length);
    const directory = view.getUint32(lying.length - 6, true);
    view.setUint32(directory + 24, MAX_EMOJI_SIZE, true);
    const pack = await readPack([
      new File([lying as Uint8Array<ArrayBuffer>], "b.zip"),
    ]);
    expect(pack.items.every((i) => i.image.size <= MAX_EMOJI_SIZE)).toBe(true);

    const many = Object.fromEntries(
      Array.from({ length: MAX_PACK_IMAGES + 1 }, (_, i) => [`e${i}.png`, png]),
    );
    const capped = await readPack([zipOf(many)]);
    expect(capped.items).toHaveLength(MAX_PACK_IMAGES);
    expect(capped.skipped).toHaveLength(1);
  });

  it("reports a broken zip", async () => {
    expect((await readPack([new File(["nope"], "x.zip")])).skipped).toEqual([
      { file: "x.zip", reason: "not a working zip" },
    ]);
  });
});
