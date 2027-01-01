import type { Mailbox } from "~/features/mailbox/server/schema";
import { simpleParser } from "mailparser";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  addDraftFile,
  createDraft,
  getDraft,
  listDrafts,
  saveDraft,
  sendDraft,
} from "~/features/compose/server/service";
import { startFakeGoogle } from "~/features/google/testing/fake-google";
import { parseMessage } from "~/features/inbound/server/parse-mail";
import {
  addMailbox,
  ownMailbox,
  setGoogle,
} from "~/features/mailbox/server/service";
import { makePeople } from "~/features/mailbox/testing/people";
import { fileMessage } from "~/features/threads/server/file-message";
import { getThread, listThreads } from "~/features/threads/server/service";
import { db } from "~/platform/db";

const google = await startFakeGoogle(3298);
const people = await makePeople("mari");
const box = () => people.box("mari");

async function connect(
  to: () => Promise<Mailbox> = box,
  email = "mari.tamm@gmail.example",
) {
  const code = await fetch(
    `${google.url}/fake/consent?answer=allow&send=1&redirect_uri=http://x.example/&scope=openid&code_challenge=${CHALLENGE}`,
    { redirect: "manual" },
  ).then((answer) =>
    new URL(answer.headers.get("location")!).searchParams.get("code"),
  );
  const token = (await fetch(`${google.url}/token`, {
    method: "POST",
    body: new URLSearchParams({
      client_id: "fake-client",
      client_secret: "fake-secret",
      grant_type: "authorization_code",
      redirect_uri: "http://x.example/",
      code: code!,
      code_verifier: "verifier",
    }),
  }).then((answer) => answer.json())) as { refresh_token: string };
  await setGoogle(db, await to(), {
    email,
    name: "Mari Tamm",
    refreshToken: token.refresh_token,
  });
}
const CHALLENGE = "iMnq5o6zALKXGivsnlom_0F5_WYda32GHkxlV7mq7hQ";

async function incoming(mail: string) {
  const raw = Buffer.from(mail.replaceAll("\n", "\r\n"));
  const { threadId } = await fileMessage(
    db,
    await box(),
    await parseMessage(raw),
    raw,
    { at: new Date(), outgoing: false, unread: true, place: "inbox" },
  );
  return getThread(db, [await box()], threadId);
}

beforeAll(() => connect());
beforeEach(() => {
  google.sent.length = 0;
});
afterAll(async () => {
  await google.close();
  await people.remove();
});

const offer = `From: Marko Rand <marko@rand.example>
To: Mari Tamm <mari.tamm@gmail.example>, Liis <liis@kask.example>
Subject: Terrassi hind
Message-ID: <offer-1@rand.example>
References: <older@rand.example>
Content-Type: multipart/mixed; boundary=b

--b
Content-Type: text/plain; charset=utf-8

Hind on 4280 eurot.
--b
Content-Type: application/pdf; name=pakkumine.pdf
Content-Disposition: attachment; filename=pakkumine.pdf

%PDF offer
--b--
`;

describe("sending", () => {
  it("answers everyone inside the thread", async () => {
    const { thread, messages } = await incoming(offer);
    const id = await createDraft(db, await box(), {
      mode: "replyAll",
      messageId: messages[0]!.id,
    });
    const draft = await getDraft(db, [await box()], id);
    expect(draft.content).toMatchObject({
      to: "Marko Rand <marko@rand.example>",
      cc: "Liis <liis@kask.example>",
      subject: "Re: Terrassi hind",
    });
    expect(draft.content.text).toContain("> Hind on 4280 eurot.");
    await saveDraft(db, await box(), id, {
      ...draft.content,
      bcc: "peeter@magi.example",
      text: "Sobib, alustame jaanuaris.",
    });
    const { threadId } = await sendDraft(db, await box(), id);
    expect(threadId).toBe(thread.id);

    const mail = await simpleParser(google.sent[0]!.raw);
    expect(mail.from!.text).toBe('"Mari Tamm" <mari.tamm@gmail.example>');
    expect(mail.inReplyTo).toBe("<offer-1@rand.example>");
    expect(mail.references).toEqual([
      "<older@rand.example>",
      "<offer-1@rand.example>",
    ]);
    expect(mail.bcc).toMatchObject({ text: "peeter@magi.example" });
    expect(await listDrafts(db, [await box()])).toEqual([]);
    const after = await getThread(db, [await box()], thread.id);
    expect(after.messages.at(-1)).toMatchObject({
      outgoing: true,
      text: "Sobib, alustame jaanuaris.",
    });
    expect(after.thread.place).toBe("inbox");

    const next = await createDraft(db, await box(), {
      mode: "reply",
      messageId: after.messages.at(-1)!.id,
    });
    expect((await getDraft(db, [await box()], next)).content.to).toContain(
      "marko@",
    );
    await sendDraft(db, await box(), next);
    expect(google.sent[1]!.threadId).toBe(google.sent[0]!.threadId);
  });

  it("answers from another address of the person, and keeps the answer in the conversation", async () => {
    const mari = people.user("mari");
    await addMailbox(db, mari, "mari@puuviljaaed.example");
    const work = () => ownMailbox(db, mari, 2);
    await connect(work, "mari@puuviljaaed.example");
    const { thread, messages } = await incoming(
      offer
        .replace("offer-1", "offer-3")
        .replace("older@", "older-3@")
        .replace("Terrassi hind", "Aia hind"),
    );
    const id = await createDraft(db, await box(), {
      mode: "reply",
      messageId: messages[0]!.id,
    });
    const draft = await getDraft(db, [await box()], id);
    expect(draft).toMatchObject({ box: 1, from: 1 });
    await saveDraft(db, await box(), id, draft.content, await work());
    expect(await getDraft(db, [await box()], id)).toMatchObject({ from: 2 });
    const { threadId } = await sendDraft(db, await box(), id);
    expect(threadId).toBe(thread.id);
    const mail = await simpleParser(google.sent[0]!.raw);
    expect(mail.from!.text).toContain("<mari@puuviljaaed.example>");
    expect(mail.inReplyTo).toBe("<offer-3@rand.example>");

    const fresh = await createDraft(db, await box(), {
      content: { to: "anu@puu.example", subject: "Mahl", text: "x" },
    });
    const { content } = await getDraft(db, [await box()], fresh);
    await saveDraft(db, await box(), fresh, content, await work());
    await sendDraft(db, await box(), fresh);
    const sent = await listThreads(db, [await work()], { folder: "sent" });
    expect(sent.threads).toMatchObject([{ subject: "Mahl" }]);
  });

  it("forwards the text and the attachment", async () => {
    const { messages } = await incoming(offer.replace("offer-1", "offer-2"));
    const id = await createDraft(db, await box(), {
      mode: "forward",
      messageId: messages[0]!.id,
    });
    const { content } = await getDraft(db, [await box()], id);
    await saveDraft(db, await box(), id, {
      ...content,
      to: "jaan@kask.example",
    });
    await addDraftFile(db, await box(), id, {
      name: "Plaan õuest.txt",
      type: "text/plain",
      bytes: Buffer.from("6 x 4 m"),
    });
    await sendDraft(db, await box(), id);
    const mail = await simpleParser(google.sent[0]!.raw);
    expect(mail.subject).toBe("Fwd: Terrassi hind");
    expect(mail.inReplyTo).toBeUndefined();
    expect(mail.text).toContain("Hind on 4280 eurot.");
    expect(
      mail.attachments.map((file) => [
        file.filename,
        file.content.toString().trim(),
      ]),
    ).toEqual([
      ["pakkumine.pdf", "%PDF offer"],
      ["Plaan õuest.txt", "6 x 4 m"],
    ]);
  });

  it("finds the thread when Gmail gave the sent mail another Message-ID", async () => {
    const id = await createDraft(db, await box(), {
      content: {
        to: "anu@puu.example",
        subject: "Kuusk",
        text: "Kas on 2 m kuuski?",
      },
    });
    const { threadId } = await sendDraft(db, await box(), id);
    const answer = await incoming(`From: Anu Puu <anu@puu.example>
To: mari.tamm@gmail.example
Subject: Re: Kuusk
Message-ID: <a1@puu.example>
In-Reply-To: <new-id-from-gmail@mail.gmail.example>

On küll.`);
    expect(answer.thread.id).toBe(threadId);
  });

  it("sends a draft once when two clicks come together", async () => {
    const id = await createDraft(db, await box(), {
      content: { to: "anu@puu.example", subject: "Üks", text: "x" },
    });
    const now = await box();
    const results = await Promise.allSettled([
      sendDraft(db, now, id),
      sendDraft(db, now, id),
    ]);
    expect(results.map((item) => item.status).sort()).toEqual([
      "fulfilled",
      "rejected",
    ]);
    expect(google.sent).toHaveLength(1);
  });

  it("keeps the draft when the mail does not go out", async () => {
    const id = await createDraft(db, await box(), {
      content: { to: "anu@puu.example", subject: "Limiit", text: "x" },
    });
    google.failNext(429, "rateLimitExceeded");
    await expect(sendDraft(db, await box(), id)).rejects.toThrow(
      /was not sent/,
    );
    await saveDraft(db, await box(), id, {
      to: "not an address",
      cc: "",
      bcc: "",
      subject: "Limiit",
      text: "x",
    });
    await expect(sendDraft(db, await box(), id)).rejects.toThrow(
      /not an e-mail address/,
    );
    expect(google.sent).toHaveLength(0);
    expect(await getDraft(db, [await box()], id)).toBeTruthy();
  });

  it("takes no headers from the subject or a name", async () => {
    const id = await createDraft(db, await box(), {
      content: {
        to: "anu@puu.example",
        subject: "Tere\r\nBcc: evil@example.com",
        text: "x",
      },
    });
    await sendDraft(db, await box(), id);
    expect((await simpleParser(google.sent[0]!.raw)).bcc).toBeUndefined();
  });

  it("asks to connect again when Google ended the access", async () => {
    const { forgetAccessToken } =
      await import("~/features/google/server/gmail");
    google.forgetTokens();
    forgetAccessToken(await box());
    const id = await createDraft(db, await box(), {
      content: { to: "anu@puu.example", subject: "Kaob", text: "x" },
    });
    await expect(sendDraft(db, await box(), id)).rejects.toThrow(
      /Connect Gmail again/,
    );
    expect((await box()).googleLostAt).not.toBeNull();
    expect(
      (await listThreads(db, [await box()], { folder: "sent" })).threads.length,
    ).toBeGreaterThan(0);
  });
});
