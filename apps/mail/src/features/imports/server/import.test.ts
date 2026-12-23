import { afterAll, describe, expect, it } from "vitest";
import { PART_BYTES } from "~/features/imports/part-size";
import { splitMbox } from "~/features/imports/server/mbox";
import { queueImport } from "~/features/imports/server/run-import";
import {
  addPart,
  listImports,
  startImport,
} from "~/features/imports/server/service";
import { parseMessage } from "~/features/inbound/server/parse-mail";
import { makePeople } from "~/features/mailbox/testing/people";
import { fileMessage } from "~/features/threads/server/file-message";
import {
  getThread,
  listLabels,
  listThreads,
} from "~/features/threads/server/service";
import { db } from "~/platform/db";

const people = await makePeople("mari");
const box = () => people.box("mari");
afterAll(() => people.remove());

function mail(id: number, head: string, body: string) {
  return `From ${1_800_000_000_000_000_000n + BigInt(id)}@xxx Mon Mar 02 10:${String(id).padStart(2, "0")}:00 +0000 2026\r\nMessage-ID: <m${id}@x.example>\r\nDate: Mon, 2 Mar 2026 10:${String(id).padStart(2, "0")}:00 +0000\r\n${head}\r\n\r\n${body}\r\n\r\n`;
}

// Like Takeout writes it, the newest first.
const MBOX = [
  mail(
    9,
    "X-GM-THRID: 1700000000000000001\r\nX-Gmail-Labels: Sent\r\nFrom: mari.tamm@gmail.example\r\nTo: liis@kool.example\r\nSubject: Re: Lasteaed",
    "Tuleme.",
  ),
  mail(
    8,
    'X-GM-THRID: 1700000000000000001\r\nX-Gmail-Labels: Inbox,Unread,Category Updates,"Kool, lasteaed"\r\nFrom: liis@kool.example\r\nSubject: Lasteaed',
    "Koosolek on homme.\r\n>From kell 18 saalis.\r\n\r\nFrom here it is not a new mail.",
  ),
  mail(
    7,
    "X-GM-THRID: 1700000000000000002\r\nX-Gmail-Labels: Archived\r\nFrom: pood@x.example\r\nSubject: Kviitung",
    "12,90",
  ),
  mail(
    6,
    "X-GM-THRID: 1700000000000000003\r\nX-Gmail-Labels: Drafts\r\nFrom: mari.tamm@gmail.example\r\nSubject: Pooleli",
    "...",
  ),
  mail(
    5,
    "X-GM-THRID: 1700000000000000004\r\nX-Gmail-Labels: Spam\r\nFrom: a@b.example\r\nSubject: Võitsid",
    "!",
  ),
].join("");

async function upload(name: string, bytes: Buffer) {
  const started = await startImport(db, await box(), {
    name,
    size: bytes.length,
  });
  for (let part = started.parts; part * PART_BYTES < bytes.length; part += 1)
    await addPart(
      db,
      await box(),
      started.id,
      part,
      bytes.subarray(part * PART_BYTES, (part + 1) * PART_BYTES),
    );
  // The queue is empty when an import that does nothing has run.
  await queueImport(db, started.id);
  return (await listImports(db, await box())).find(
    (item) => item.id === started.id,
  )!;
}

describe("mbox import", () => {
  it("brings in threads, places and labels", async () => {
    // One of them came by forwarding already.
    const raw = Buffer.from(
      "Message-ID: <m7@x.example>\r\nFrom: pood@x.example\r\nSubject: Kviitung\r\n\r\n12,90",
    );
    await fileMessage(db, await box(), await parseMessage(raw), raw, {
      at: new Date(),
      outgoing: false,
      unread: false,
      place: "inbox",
    });
    expect(await upload("Kõik kirjad.mbox", Buffer.from(MBOX))).toMatchObject({
      state: "done",
      added: 3,
      duplicates: 1,
      skipped: 1,
    });
    const inbox = await listThreads(db, await box(), { folder: "inbox" });
    const school = inbox.threads.find((item) => item.subject === "Lasteaed")!;
    expect(school).toMatchObject({
      messages: 2,
      unread: 1,
      labels: [{ name: "Kool, lasteaed" }],
    });
    const { messages } = await getThread(db, await box(), school.id);
    expect(messages.map((item) => item.outgoing)).toEqual([false, true]);
    expect(messages[0]!.at.toISOString()).toBe("2026-03-02T10:08:00.000Z");
    expect(messages[0]!.text).toContain("\nFrom kell 18 saalis.");
    expect(messages[0]!.text).toContain("From here it is not a new mail.");
    expect(
      (await listThreads(db, await box(), { folder: "trash" })).threads,
    ).toHaveLength(1);
    expect(
      (await listLabels(db, await box())).map((item) => item.name),
    ).toEqual(["Kool, lasteaed"]);
  });

  it("adds nothing the second time", async () => {
    expect(await upload("Again.mbox", Buffer.from(MBOX))).toMatchObject({
      added: 0,
      duplicates: 4,
    });
  });

  it("goes on with an upload that stopped, over a part border", async () => {
    // The second mail lies on both sides of the border.
    const long = "x".repeat(PART_BYTES - 200);
    const bytes = Buffer.from(
      mail(21, "From: a@b.example\r\nSubject: Pikk", long) +
        mail(22, "From: a@b.example\r\nSubject: Piiril", "y".repeat(500)),
    );
    const file = { name: "Suur.mbox", size: bytes.length };
    const first = await startImport(db, await box(), file);
    await addPart(db, await box(), first.id, 0, bytes.subarray(0, PART_BYTES));
    await expect(
      addPart(db, await box(), first.id, 1, bytes.subarray(0, 10)),
    ).rejects.toThrow(/out of step/);
    const again = await startImport(db, await box(), file);
    expect(again).toMatchObject({ id: first.id, parts: 1 });
    expect(await upload("Suur.mbox", bytes)).toMatchObject({
      id: first.id,
      state: "done",
      added: 2,
    });
  });

  it("splits the same way wherever the chunks are cut", async () => {
    const bytes = Buffer.from(MBOX);
    for (const size of [1, 7, 64, 1000]) {
      const found: string[] = [];
      async function* chunks() {
        for (let at = 0; at < bytes.length; at += size)
          yield bytes.subarray(at, at + size);
      }
      for await (const item of splitMbox(chunks()))
        found.push(/<m\d+/.exec(item!.raw.toString())![0]);
      expect(found).toEqual(["<m9", "<m8", "<m7", "<m6", "<m5"]);
    }
  });
});
