import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import type { AddressInfo } from "node:net";
import type { SendMailOptions, Transporter } from "nodemailer";
import { eq } from "drizzle-orm";
import nodemailer from "nodemailer";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { startFakeGoogle } from "~/features/google/testing/fake-google";
import { messageFiles } from "~/features/inbound/server/parse-mail";
import { createReceiver } from "~/features/inbound/server/receiver";
import {
  forwardingOf,
  inboundAddress,
  setGoogle,
} from "~/features/mailbox/server/service";
import { makePeople } from "~/features/mailbox/testing/people";
import { getSealed } from "~/features/storage/server/blob-store";
import { rawKey } from "~/features/threads/server/file-message";
import { message, thread } from "~/features/threads/server/schema";
import {
  getThread,
  listThreads,
  updateThreads,
} from "~/features/threads/server/service";
import { db, pool } from "~/platform/db";
import { env } from "~/platform/env";

const google = await startFakeGoogle(3298);
const people = await makePeople("mari", "jaan", "kati", "peeter");
const receiver = createReceiver();
let transport: Transporter;

async function deliver(to: string, mail: SendMailOptions & { from: string }) {
  return transport.sendMail({
    ...mail,
    to: "mari.tamm@gmail.example",
    envelope: { from: "bounce@example.com", to },
  });
}

const PDF = Buffer.from("%PDF-1.4 the lease of Kase 5");
const lease = {
  from: "Grete Saar <grete@kinnisvara.example>",
  subject: "Üürileping, Kase 5",
  text: "Tere Mari,\n\nleping on manuses. Võti on naabri käes.",
  messageId: "<lease-1@kinnisvara.example>",
  attachments: [{ filename: "Üürileping.pdf", content: PDF }],
};

beforeAll(async () => {
  await new Promise<void>((done) => {
    receiver.listen(0, "127.0.0.1", done);
  });
  const { port } = receiver.server.address() as AddressInfo;
  transport = nodemailer.createTransport({ host: "127.0.0.1", port });
});

afterAll(async () => {
  await new Promise<void>((done) => {
    receiver.close(done);
  });
  await google.close();
  await people.remove();
});

describe("mail receiver", () => {
  it("files a mail with its attachment, and sends of it twice once", async () => {
    const box = await people.box("mari");
    await deliver(inboundAddress(box), lease);
    await deliver(inboundAddress(box), lease);
    const { threads } = await listThreads(db, [box], { folder: "inbox" });
    expect(threads).toHaveLength(1);
    expect(threads[0]).toMatchObject({
      subject: "Üürileping, Kase 5",
      preview: "Tere Mari, leping on manuses. Võti on naabri käes.",
      unread: 1,
      hasFiles: true,
      people: [{ name: "Grete Saar", address: "grete@kinnisvara.example" }],
    });
    const { messages } = await getThread(db, [box], threads[0]!.id);
    expect(messages[0]!.files).toMatchObject([
      { name: "Üürileping.pdf", size: PDF.length },
    ]);
    const raw = await getSealed(
      rawKey({ mailboxId: box.id, id: messages[0]!.id }),
    );
    expect((await messageFiles(raw!))[0]).toEqual(PDF);
  });

  it("stores no readable word in the database or on the disk", async () => {
    const box = await people.box("mari");
    const [messages, threads] = await Promise.all([
      db.select().from(message).where(eq(message.mailboxId, box.id)),
      db.select().from(thread).where(eq(thread.mailboxId, box.id)),
    ]);
    const { rows } = await pool.query("select * from mail.mailbox");
    const folder = join(env.FILES_DIR, box.id);
    const files = await Promise.all(
      (await readdir(folder)).map((name) =>
        readFile(join(folder, name), "latin1"),
      ),
    );
    expect(files).toHaveLength(1);
    const all = JSON.stringify([messages, threads, rows]) + files.join();
    for (const word of ["leping", "Kase", "grete", "kinnisvara", "naabri"])
      expect(all.toLowerCase()).not.toContain(word.toLowerCase());
  });

  it("puts answers into one thread, also when they come first", async () => {
    const box = await people.box("mari");
    await deliver(inboundAddress(box), {
      from: "peeter@magi.example",
      subject: "Re: Saun laupäeval",
      text: "Sobib!",
      messageId: "<sauna-2@magi.example>",
      references: "<sauna-1@magi.example>",
    });
    await deliver(inboundAddress(box), {
      from: "kati@kask.example",
      subject: "Saun laupäeval",
      text: "Kell 18?",
      messageId: "<sauna-1@magi.example>",
    });
    const { threads } = await listThreads(db, [box], { folder: "inbox" });
    const sauna = threads.filter((item) => item.subject.includes("Saun"));
    expect(sauna).toHaveLength(1);
    expect(sauna[0]).toMatchObject({ messages: 2, unread: 2 });
  });

  it("sends new mail of a marked sender to spam until the person takes it back", async () => {
    const box = await people.box("mari");
    const send = (subject: string, from = "Loterii <win@loto.example>") =>
      deliver(inboundAddress(box), { from, subject, text: "Võitsid!" });
    const subjects = async (folder: "inbox" | "spam") =>
      (await listThreads(db, [box], { folder })).threads
        .map((item) => item.subject)
        .filter((subject) => subject.startsWith("Loto"));
    await send("Loto 1");
    const [first] = (await listThreads(db, [box], { folder: "inbox" })).threads;
    await updateThreads(db, box, { ids: [first!.id], place: "spam" });
    await send("Loto 2");
    await send("Loto sõbralt", "Kati <kati@saar.example>");
    expect(await subjects("spam")).toEqual(["Loto 2", "Loto 1"]);
    expect(await subjects("inbox")).toEqual(["Loto sõbralt"]);
    await updateThreads(db, box, { ids: [first!.id], place: "inbox" });
    await send("Loto 3");
    expect(await subjects("spam")).toEqual(["Loto 2"]);
    expect(await subjects("inbox")).toContain("Loto 3");
  });

  it("refuses unknown addresses and people whose account is gone", async () => {
    const left = await people.box("peeter");
    await people.leave("peeter");
    for (const to of [
      `nobody@${env.MAIL_INBOUND_DOMAIN}`,
      "mari@gmail.example",
      inboundAddress(left),
    ])
      await expect(deliver(to, lease)).rejects.toMatchObject({
        responseCode: 550,
      });
  });
});

describe("Gmail's forwarding confirmation", () => {
  const confirmation = (from: string) => ({
    from,
    subject:
      "(#482913077) Gmail Forwarding Confirmation - Receive Mail from mari.tamm@gmail.example",
    text: `mari.tamm@gmail.example has requested to automatically forward mail to your email address.
Confirmation code: 482913077
To allow this, please click the link below:
https://mail-settings.google.com/mail/vf-%5BANGjdJ8-x%5D-Zq1
To cancel: https://mail-settings.google.com/mail/uf-%5BANGjdJ8-x%5D-Zq1`,
  });

  it("waits for the person when their Gmail is not connected", async () => {
    await deliver(
      inboundAddress(await people.box("jaan")),
      confirmation("forwarding-noreply@google.com"),
    );
    const box = await people.box("jaan");
    expect(forwardingOf(box)).toMatchObject({
      email: "mari.tamm@gmail.example",
      code: "482913077",
      confirmed: false,
    });
    expect(google.confirmed).toHaveLength(0);
    expect((await listThreads(db, [box], { folder: "inbox" })).threads).toEqual(
      [],
    );
  });

  it("confirms by itself when that Gmail is connected", async () => {
    await setGoogle(db, await people.box("kati"), {
      email: "mari.tamm@gmail.example",
      name: null,
      refreshToken: "x",
    });
    await deliver(
      inboundAddress(await people.box("kati")),
      confirmation("forwarding-noreply@google.com"),
    );
    expect(forwardingOf(await people.box("kati"))?.confirmed).toBe(true);
    expect(google.confirmed).toEqual(["/mail/vf-%5BANGjdJ8-x%5D-Zq1"]);
  });
});
