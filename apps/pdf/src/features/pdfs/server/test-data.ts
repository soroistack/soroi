import { randomUUID } from "node:crypto";
import type { Actor } from "~/features/pdfs/server/service";
import { sql } from "drizzle-orm";
import { PDFDocument, StandardFonts } from "pdf-lib";
import { db } from "~/platform/db";

// Test-only: a workspace with people in Account's tables, which the test database has.
export async function makeWorkspace(names: string[]) {
  const workspaceId = randomUUID();
  await db.execute(
    sql`insert into auth.workspaces (id, name) values (${workspaceId}, 'Test')`,
  );
  const people: Actor[] = [];
  for (const name of names) {
    const userId = randomUUID();
    await db.execute(sql`
      insert into auth.users (id, email, name) values (${userId}, ${`${name}-${userId}@soroi.test`}, ${name})`);
    await db.execute(sql`
      insert into auth.members (workspace_id, user_id, role) values (${workspaceId}, ${userId}, 'member')`);
    people.push({ userId, workspaceId });
  }
  return { workspaceId, people };
}

export async function dropWorkspace(workspaceId: string) {
  await db.execute(
    sql`delete from pdf.file where workspace_id = ${workspaceId}`,
  );
  await db.execute(sql`
    delete from auth.users where id in (select user_id from auth.members where workspace_id = ${workspaceId})`);
  await db.execute(sql`delete from auth.workspaces where id = ${workspaceId}`);
}

/** A PDF with one line of text per page ("Page 1 says hello") and a small form on page 1. */
export async function samplePdf(pages = 3) {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  for (let number = 1; number <= pages; number += 1) {
    const page = doc.addPage([595, 842]);
    page.drawText(`Page ${number} says hello`, {
      x: 72,
      y: 760,
      size: 18,
      font,
    });
  }
  const form = doc.getForm();
  const name = form.createTextField("name");
  name.addToPage(doc.getPage(0), { x: 72, y: 600, width: 200, height: 24 });
  const agree = form.createCheckBox("agree");
  agree.addToPage(doc.getPage(0), { x: 72, y: 560, width: 16, height: 16 });
  const plan = form.createDropdown("plan");
  plan.addOptions(["Basic", "Pro"]);
  plan.addToPage(doc.getPage(0), { x: 72, y: 520, width: 120, height: 24 });
  return doc.save();
}
