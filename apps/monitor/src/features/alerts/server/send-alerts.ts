import type { SoroiEmail } from "@soroi/suite/email";
import type { Db } from "~/platform/db";
import type { StatusDb } from "~/platform/postgres";
import { and, desc, eq, inArray, isNull, lte, or } from "drizzle-orm";
import { alertEmail } from "~/features/alerts/server/alert-email";
import { workspaceMembers } from "~/features/members/server/members";
import { env } from "~/platform/env";
import { event, issue, project } from "~/platform/schema";

const PROJECT_PAUSE_MS = 15 * 60_000;

type Send = (to: string, message: Omit<SoroiEmail, "app">) => Promise<void>;
type Row = {
  issue: typeof issue.$inferSelect;
  project: typeof project.$inferSelect;
};

export async function sendDueAlerts(
  db: Db,
  statusDb: StatusDb,
  send: Send,
  now: Date,
) {
  const rows = db
    .select({ issue, project })
    .from(issue)
    .innerJoin(project, eq(project.id, issue.projectId))
    .where(
      and(
        eq(issue.alertPending, true),
        or(
          isNull(project.alertedAt),
          lte(project.alertedAt, new Date(now.getTime() - PROJECT_PAUSE_MS)),
        ),
      ),
    )
    .orderBy(desc(issue.lastSeen))
    .all();
  for (const id of new Set(rows.map((row) => row.project.id))) {
    try {
      await alertProject(
        db,
        statusDb,
        send,
        now,
        rows.filter((row) => row.project.id === id),
      );
    } catch (error) {
      console.error("error e-mails of a project failed", error);
    }
  }
}

async function alertProject(
  db: Db,
  statusDb: StatusDb,
  send: Send,
  now: Date,
  rows: Row[],
) {
  const [first, ...rest] = rows
    .map((row) => row.issue)
    .filter((item) => item.status === "new" || item.status === "regressed");
  const target = rows[0]?.project;
  if (target?.emailAlerts && first) {
    db.update(project)
      .set({ alertedAt: now })
      .where(eq(project.id, target.id))
      .run();
    const withLatest = (item: Row["issue"]) => ({
      issue: item,
      latest: db
        .select()
        .from(event)
        .where(eq(event.issueId, item.id))
        .orderBy(desc(event.timestamp))
        .limit(1)
        .get(),
    });
    const email = alertEmail(
      target,
      [withLatest(first), ...rest.map(withLatest)],
      env.BASE_URL,
    );
    const members = await workspaceMembers(statusDb, target.workspaceId);
    const failures: unknown[] = [];
    for (const member of members) {
      await send(member.email, email).catch((error: unknown) =>
        failures.push(error),
      );
    }
    if (failures.length > 0) {
      console.error("error e-mail could not be sent", failures[0]);
      if (failures.length === members.length) return;
    }
  }
  db.update(issue)
    .set({ alertPending: false })
    .where(
      inArray(
        issue.id,
        rows.map((row) => row.issue.id),
      ),
    )
    .run();
}
