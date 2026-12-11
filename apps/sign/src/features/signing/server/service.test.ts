import { randomUUID } from "node:crypto";
import type { Owner } from "~/features/documents/server/service";
import { eq, sql } from "drizzle-orm";
import { afterAll, describe, expect, it, vi } from "vitest";
import { sendToEveryone } from "~/features/documents/server/outputs";
import { document, signer } from "~/features/documents/server/schema";
import {
  addSigner,
  createDocument,
  getDocument,
  listDocuments,
  ownDocument,
  removeSigner,
} from "~/features/documents/server/service";
import {
  sendEmailCode,
  signingView,
  signWithEmail,
} from "~/features/signing/server/service";
import { db } from "~/platform/db";

const owner: Owner = {
  userId: randomUUID(),
  workspaceId: randomUUID(),
  name: "Mari",
  email: "mari@soroi.test",
};
const stranger: Owner = { ...owner, userId: randomUUID() };
const request = { ip: "203.0.113.9", userAgent: "test" };

afterAll(async () => {
  await db.execute(
    sql`delete from sign.document where workspace_id = ${owner.workspaceId}`,
  );
});

// The console mailer prints the code. The test reads it from there.
function lastCode(spy: { mock: { calls: unknown[][] } }) {
  const text = spy.mock.calls.map((call) => String(call[0])).join("\n");
  return [...text.matchAll(/signing code is (\d{6})/g)].at(-1)?.[1] ?? "";
}

describe("signing with an e-mail code", () => {
  it("collects signatures and completes the document", async () => {
    const log = vi.spyOn(console, "info").mockImplementation(() => {});
    const doc = await createDocument(db, owner, {
      fileName: "Lease.pdf",
      mime: "application/pdf",
      bytes: new TextEncoder().encode("%PDF-1.7 test"),
    });
    await expect(ownDocument(db, stranger, doc.id)).rejects.toThrow();

    const anna = await addSigner(db, owner, {
      documentId: doc.id,
      name: "Anna",
      email: "Anna@Example.test",
      invite: true,
    });
    expect(anna.invited).toBe(true);
    await expect(
      addSigner(db, owner, {
        documentId: doc.id,
        name: "Anna again",
        email: "anna@example.test",
        invite: false,
      }),
    ).rejects.toThrow("already on the list");
    const jaan = await addSigner(db, owner, {
      documentId: doc.id,
      name: "Jaan",
      email: "jaan@example.test",
      invite: false,
    });
    const tokenOf = (url: string) => url.split("/s/")[1]!;

    const view = await signingView(db, tokenOf(anna.url));
    expect(view.me.email).toBe("anna@example.test");
    expect(view.signers).toHaveLength(2);
    expect(JSON.stringify(view)).not.toContain(tokenOf(jaan.url));

    await sendEmailCode(db, tokenOf(anna.url));
    await expect(sendEmailCode(db, tokenOf(anna.url))).rejects.toThrow(
      "less than a minute",
    );
    await expect(
      signWithEmail(
        db,
        tokenOf(anna.url),
        { code: "000000", name: "Anna Smith" },
        request,
      ),
    ).rejects.toThrow("The code is wrong");
    await signWithEmail(
      db,
      tokenOf(anna.url),
      { code: lastCode(log), name: "Anna Smith" },
      request,
    );
    await expect(removeSigner(db, owner, doc.id, anna.id)).rejects.toThrow(
      "cannot be removed",
    );

    let detail = await getDocument(db, owner, doc.id);
    expect(detail.status).toBe("waiting");
    expect(detail.signers[0]).toMatchObject({
      method: "email",
      signedName: "Anna Smith",
    });

    // Taking off the last unsigned person completes the document.
    await removeSigner(db, owner, doc.id, jaan.id);
    detail = await getDocument(db, owner, doc.id);
    expect(detail.status).toBe("signed");
    const [row] = await db.select().from(signer).where(eq(signer.id, anna.id));
    expect(row!.ip).toBe("203.0.113.9");

    const [fresh] = await db
      .select()
      .from(document)
      .where(eq(document.id, doc.id));
    log.mockClear();
    expect(await sendToEveryone(db, fresh!, owner.email)).toBe(2);
    const mails = log.mock.calls.map((call) => String(call[0]));
    expect(mails.some((text) => text.includes("anna@example.test"))).toBe(true);
    expect(mails.join("\n")).toContain("Lease - signatures.pdf");

    const list = await listDocuments(db, owner);
    expect(list.find((item) => item.id === doc.id)?.status).toBe("signed");
    expect(await listDocuments(db, stranger)).toEqual([]);
    log.mockRestore();
  });
});
