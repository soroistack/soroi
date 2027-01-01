import { afterAll, describe, expect, it } from "vitest";
import { parseMessage } from "~/features/inbound/server/parse-mail";
import {
  addMailbox,
  addressOf,
  ownMailbox,
  ownMailboxes,
  removeMailbox,
} from "~/features/mailbox/server/service";
import { makePeople } from "~/features/mailbox/testing/people";
import { fileMessage } from "~/features/threads/server/file-message";
import { getThread, listThreads } from "~/features/threads/server/service";
import { db } from "~/platform/db";

const people = await makePeople("mari", "jaan");
const mari = people.user("mari");
afterAll(() => people.remove());

describe("several addresses of one person", () => {
  it("keeps the mail of each apart, and never drops one that has mail", async () => {
    const work = await addMailbox(db, mari, "Mari@Puuviljaaed.example");
    expect(work.number).toBe(2);
    expect(addressOf(work)).toBe("mari@puuviljaaed.example");
    await expect(
      addMailbox(db, mari, "mari@puuviljaaed.example"),
    ).rejects.toMatchObject({ code: "CONFLICT" });
    const raw = Buffer.from(
      "From: a@b.example\r\nSubject: Mahl\r\n\r\n48 pudelit",
    );
    const { threadId } = await fileMessage(
      db,
      work,
      await parseMessage(raw),
      raw,
      { at: new Date(), outgoing: false, unread: true, place: "inbox" },
    );
    const home = await ownMailbox(db, mari, 1);
    expect(
      (await listThreads(db, [home], { folder: "inbox" })).threads,
    ).toEqual([]);
    await expect(getThread(db, [home], threadId)).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
    const all = await listThreads(db, await ownMailboxes(db, mari), {
      folder: "inbox",
    });
    expect(all.threads).toMatchObject([{ id: threadId, box: 2 }]);
    const jaan = await ownMailboxes(db, people.user("jaan"));
    expect((await listThreads(db, jaan, { folder: "inbox" })).threads).toEqual(
      [],
    );
    await expect(removeMailbox(db, work)).rejects.toMatchObject({
      code: "CONFLICT",
    });
  });

  it("frees the number of an empty one, and one always stays", async () => {
    const third = await addMailbox(db, mari, "mari@kase5.example");
    await removeMailbox(db, third);
    expect(await ownMailboxes(db, mari)).toHaveLength(2);
    await expect(
      removeMailbox(db, await people.box("jaan")),
    ).rejects.toMatchObject({ code: "CONFLICT" });
  });

  it("finds nobody else's mailbox by its number", async () => {
    await expect(ownMailbox(db, people.user("jaan"), 2)).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
  });
});
