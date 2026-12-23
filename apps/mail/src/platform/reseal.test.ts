import { randomBytes } from "node:crypto";
import { keysFromEnv, SealError } from "@soroi/encryption";
import { afterAll, expect, it } from "vitest";
import { parseMessage } from "~/features/inbound/server/parse-mail";
import { makePeople } from "~/features/mailbox/testing/people";
import { blobStore } from "~/features/storage/server/blob-store";
import { fileMessage, rawKey } from "~/features/threads/server/file-message";
import { message } from "~/features/threads/server/schema";
import { db, pool } from "~/platform/db";
import { checkKeys } from "~/platform/encryption";
import { reseal } from "~/platform/reseal";

const people = await makePeople("mari");
afterAll(() => people.remove());

const setting = (value: string) =>
  keysFromEnv({ APP_ENV: "test", KEYS: value }, "KEYS");

it("changes the key of every value and file, and stops a start without the key", async () => {
  const raw = Buffer.from("From: a@b.example\r\nSubject: Tere\r\n\r\nSisu");
  await fileMessage(
    db,
    await people.box("mari"),
    await parseMessage(raw),
    raw,
    {
      at: new Date(),
      outgoing: false,
      unread: true,
      place: "inbox",
    },
  );
  const old = process.env.MAIL_ENCRYPTION_KEYS!;
  const fresh = randomBytes(32).toString("base64");
  const only = setting(fresh);
  await expect(checkKeys(pool, only)).rejects.toThrow(SealError);
  expect(await reseal(pool, setting(`${fresh},${old}`))).toBe(0);
  await checkKeys(pool, only);
  const [row] = await db.select().from(message);
  const file = await blobStore().get(rawKey(row!));
  expect(file!.toString("latin1", 0, 16)).toBe(only.write!.header);
  // Back, so the other tests can read the database.
  expect(await reseal(pool, setting(`${old},${fresh}`))).toBe(0);
});
