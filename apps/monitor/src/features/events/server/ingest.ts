import { createHash } from "node:crypto";
import type { NormalizedEvent } from "~/features/events/event-types";
import type { Db } from "~/platform/db";
import { and, eq } from "drizzle-orm";
import { describeEvent, fingerprintParts } from "~/features/events/grouping";
import { event, issue } from "~/platform/schema";

export type IngestResult = {
  issueId: number;
  outcome: "new" | "regressed" | "existing" | "duplicate";
};

export function ingestEvent(
  db: Db,
  projectId: string,
  input: NormalizedEvent,
): IngestResult {
  const fingerprint = createHash("sha1")
    .update(fingerprintParts(input).join("\n"))
    .digest("hex");
  const { title, subtitle, culprit } = describeEvent(input);

  return db.transaction((tx) => {
    const duplicate = tx
      .select({ issueId: event.issueId })
      .from(event)
      .where(eq(event.id, input.eventId))
      .get();
    if (duplicate) return { issueId: duplicate.issueId, outcome: "duplicate" };

    const existing = tx
      .select()
      .from(issue)
      .where(
        and(eq(issue.projectId, projectId), eq(issue.fingerprint, fingerprint)),
      )
      .get();

    let issueId: number;
    let outcome: IngestResult["outcome"];
    if (!existing) {
      const created = tx
        .insert(issue)
        .values({
          projectId,
          fingerprint,
          title,
          subtitle,
          culprit,
          level: input.level,
          status: "new",
          alertPending: true,
          eventCount: 1,
          firstSeen: input.timestamp,
          lastSeen: input.timestamp,
          firstRelease: input.release,
          lastRelease: input.release,
        })
        .returning({ id: issue.id })
        .get();
      issueId = created.id;
      outcome = "new";
    } else {
      const isLater = input.timestamp >= existing.lastSeen;
      // A resolved issue that comes back reopens as regressed. Ignored issues stay quiet.
      const regressed = existing.status === "resolved";
      tx.update(issue)
        .set({
          eventCount: existing.eventCount + 1,
          lastSeen: isLater ? input.timestamp : existing.lastSeen,
          lastRelease: isLater ? input.release : existing.lastRelease,
          subtitle: isLater ? subtitle : existing.subtitle,
          ...(regressed
            ? {
                status: "regressed" as const,
                regressedAt: input.timestamp,
                resolvedAt: null,
                alertPending: true,
              }
            : {}),
        })
        .where(eq(issue.id, existing.id))
        .run();
      issueId = existing.id;
      outcome = regressed ? "regressed" : "existing";
    }

    tx.insert(event)
      .values({
        id: input.eventId,
        issueId,
        projectId,
        platform: input.platform,
        sdk: input.sdk,
        level: input.level,
        timestamp: input.timestamp,
        release: input.release,
        environment: input.environment,
        message: input.message,
        exception: input.exception,
        request: input.request,
        user: input.user,
        tags: input.tags,
        breadcrumbs: input.breadcrumbs,
      })
      .run();
    return { issueId, outcome };
  });
}
