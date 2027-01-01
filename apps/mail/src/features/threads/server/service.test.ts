import type { FileOptions } from "~/features/threads/server/file-message";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  createDraft,
  getDraft,
  listDrafts,
} from "~/features/compose/server/service";
import { parseMessage } from "~/features/inbound/server/parse-mail";
import { makePeople } from "~/features/mailbox/testing/people";
import { searchThreads } from "~/features/search/server/search";
import { fileMessage } from "~/features/threads/server/file-message";
import {
  createLabel,
  deleteThreads,
  getThread,
  listLabels,
  listThreads,
  mailCounts,
  requireMessage,
  updateThreads,
} from "~/features/threads/server/service";
import { db } from "~/platform/db";

const people = await makePeople("mari", "jaan");

async function file(
  name: "mari" | "jaan",
  mail: { from: string; subject: string; text: string; at?: string },
  options: Partial<FileOptions> = {},
) {
  const raw = Buffer.from(
    `From: ${mail.from}\r\nTo: mari.tamm@gmail.example\r\nSubject: ${mail.subject}\r\nMessage-ID: <${Math.random()}@x.example>\r\nContent-Type: text/plain; charset=utf-8\r\n\r\n${mail.text}`,
  );
  const { threadId } = await fileMessage(
    db,
    await people.box(name),
    await parseMessage(raw),
    raw,
    {
      at: new Date(mail.at ?? "2026-12-20T10:00:00Z"),
      outgoing: false,
      unread: true,
      place: "inbox",
      ...options,
    },
  );
  return threadId;
}

let invoice = "";
let school = "";

beforeAll(async () => {
  invoice = await file("mari", {
    from: "Elektrum <arve@elektrum.example>",
    subject: "Arve 88412",
    text: "Summa 63,40 eurot, tähtaeg 5. jaanuar.",
  });
  school = await file("mari", {
    from: "Liis Kask <liis@kool.example>",
    subject: "Jõulupidu",
    text: "Pidu algab kell 17 saalis.",
    at: "2026-12-21T10:00:00Z",
  });
});

afterAll(() => people.remove());

describe("mailbox of one person", () => {
  it("moves, labels and reads threads", async () => {
    const box = await people.box("mari");
    const label = await createLabel(db, box, "Kodu");
    await updateThreads(db, box, {
      ids: [invoice],
      place: "archive",
      unread: false,
      addLabels: [label.id],
    });
    const inbox = await listThreads(db, [box], { folder: "inbox" });
    expect(inbox.threads.map((item) => item.id)).toEqual([school]);
    const labelled = await listThreads(db, [box], {
      folder: "inbox",
      label: label.name,
    });
    expect(labelled.threads[0]).toMatchObject({
      id: invoice,
      unread: 0,
      labels: [{ name: "Kodu" }],
    });
    expect(await mailCounts(db, [box])).toMatchObject({
      unread: 1,
      messages: 2,
    });
    await updateThreads(db, box, { ids: [invoice], unread: true });
    expect((await getThread(db, [box], invoice)).thread.unread).toBe(1);
  });

  it("goes through a long list page by page", async () => {
    const box = await people.box("mari");
    const first = await listThreads(db, [box], { folder: "inbox", limit: 1 });
    expect(first.next).toBeNull();
    await updateThreads(db, box, { ids: [invoice], place: "inbox" });
    const again = await listThreads(db, [box], { folder: "inbox", limit: 1 });
    const second = await listThreads(db, [box], {
      folder: "inbox",
      limit: 1,
      before: again.next!,
    });
    expect([again.threads[0]!.id, second.threads[0]!.id]).toEqual([
      school,
      invoice,
    ]);
    expect(second.next).toBeNull();
  });

  it("finds mail by words, sender and accents left out", async () => {
    const box = await people.box("mari");
    const ids = async (query: string) =>
      (await searchThreads(db, [box], query)).threads.map((item) => item.id);
    expect(await ids("tahtaeg")).toEqual([invoice]);
    expect(await ids("from:liis pidu")).toEqual([school]);
    expect(await ids("from:liis arve")).toEqual([]);
    expect(await ids('subject:"arve 88412"')).toEqual([invoice]);
    expect(await ids("after:2026-12-21")).toEqual([school]);
    expect(await ids("has:attachment")).toEqual([]);
    expect(await ids("kodu")).toEqual([invoice]);
    expect(await ids("label:kodu 88412")).toEqual([invoice]);
    expect(await ids("label:kodu pidu")).toEqual([]);
    expect(await ids("label:pole")).toEqual([]);
  });

  it("deletes for good only from the trash", async () => {
    const box = await people.box("mari");
    const id = await file("mari", {
      from: "a@b.example",
      subject: "Reklaam",
      text: "x",
    });
    await expect(deleteThreads(db, box, [id])).rejects.toThrow(/trash first/);
    await updateThreads(db, box, { ids: [id], place: "trash" });
    await deleteThreads(db, box, [id]);
    await expect(getThread(db, [box], id)).rejects.toThrow(/does not exist/);
  });
});

describe("another person", () => {
  it("sees none of it", async () => {
    const jaan = await people.box("jaan");
    for (const folder of ["inbox", "archive", "trash", "sent"] as const)
      expect((await listThreads(db, [jaan], { folder })).threads).toEqual([]);
    expect((await searchThreads(db, [jaan], "arve")).threads).toEqual([]);
    expect(await listLabels(db, [jaan])).toEqual([]);
    expect(await mailCounts(db, [jaan])).toEqual({
      unread: 0,
      drafts: 0,
      messages: 0,
    });
  });

  it("cannot reach it by id", async () => {
    const mari = await people.box("mari");
    const jaan = await people.box("jaan");
    const [label] = await listLabels(db, [mari]);
    const { messages } = await getThread(db, [mari], invoice);
    const draft = await createDraft(db, mari, {
      content: { subject: "Vastus" },
    });
    const own = await file("jaan", {
      from: "a@b.example",
      subject: "Jaani kiri",
      text: "x",
    });
    const attempts = [
      () => getThread(db, [jaan], invoice),
      () => requireMessage(db, jaan, messages[0]!.id),
      () => updateThreads(db, jaan, { ids: [invoice], place: "trash" }),
      () => updateThreads(db, jaan, { ids: [own, invoice], unread: false }),
      () => updateThreads(db, jaan, { ids: [own], addLabels: [label!.id] }),
      () => deleteThreads(db, jaan, [invoice]),
      () => getDraft(db, [jaan], draft),
      () =>
        createDraft(db, jaan, { mode: "reply", messageId: messages[0]!.id }),
    ];
    for (const attempt of attempts)
      await expect(attempt()).rejects.toThrow(/does not exist/);
    expect((await getThread(db, [mari], invoice)).thread.place).toBe("inbox");
    expect(await listDrafts(db, [jaan])).toEqual([]);
    const list = await listThreads(db, [jaan], {
      folder: "inbox",
      label: label!.name,
    });
    expect(list.threads).toEqual([]);
  });
});
