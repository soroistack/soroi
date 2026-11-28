import type { ChangeActor } from "~/features/translations/server/apply-changes";
import type { DbOrTx } from "~/platform/db";
import { and, eq, isNotNull } from "drizzle-orm";
import { project } from "~/features/projects/server/schema";
import {
  changeSet,
  revision,
  translation,
  translationKey,
} from "~/features/translations/server/schema";

function defaultMessage(count: number, group: string | null) {
  const drafts = count === 1 ? "1 draft" : `${count} drafts`;
  return group ? `Published ${drafts} from "${group}"` : `Published ${drafts}`;
}

// Makes drafts live: all of them, or one draft group. One change set, so a release reads as one entry.
export async function publishDrafts(
  db: DbOrTx,
  input: {
    projectId: string;
    actor: ChangeActor;
    group: string | null;
    message?: string;
  },
) {
  return db.transaction(async (tx) => {
    const [locked] = await tx
      .select({ changeCount: project.changeCount })
      .from(project)
      .where(eq(project.id, input.projectId))
      .for("update");
    if (!locked) throw new Error(`Project ${input.projectId} not found`);

    const drafts = await tx
      .select({
        keyId: translation.keyId,
        keyName: translationKey.key,
        locale: translation.locale,
        value: translation.value,
        draftValue: translation.draftValue,
        draftGroup: translation.draftGroup,
      })
      .from(translation)
      .innerJoin(translationKey, eq(translationKey.id, translation.keyId))
      .where(
        and(
          eq(translationKey.projectId, input.projectId),
          isNotNull(translation.draftValue),
          input.group ? eq(translation.draftGroup, input.group) : undefined,
        ),
      );
    if (drafts.length === 0) return { published: 0, changeSet: null };

    const now = new Date();
    for (const draft of drafts) {
      await tx
        .update(translation)
        .set({
          value: draft.draftValue,
          draftValue: null,
          draftGroup: null,
          updatedAt: now,
          updatedById: input.actor.userId,
          syncedAt: now,
          // A draft that replaces a live text is new content. Filling an empty text is not.
          ...(draft.value !== null ? { contentChangedAt: now } : {}),
        })
        .where(
          and(
            eq(translation.keyId, draft.keyId),
            eq(translation.locale, draft.locale),
          ),
        );
    }

    const number = locked.changeCount + 1;
    await tx
      .update(project)
      .set({ changeCount: number })
      .where(eq(project.id, input.projectId));
    const message =
      input.message?.trim() || defaultMessage(drafts.length, input.group);
    const [created] = await tx
      .insert(changeSet)
      .values({
        projectId: input.projectId,
        number,
        message,
        source: input.actor.source,
        authorId: input.actor.userId,
        tokenName: input.actor.tokenName ?? null,
        createdAt: now,
      })
      .returning({ id: changeSet.id, number: changeSet.number });
    if (!created) throw new Error("Change set insert returned nothing");

    await tx.insert(revision).values(
      drafts.map((draft) => ({
        changeSetId: created.id,
        projectId: input.projectId,
        keyId: draft.keyId,
        keyName: draft.keyName,
        locale: draft.locale,
        kind: "draft_published" as const,
        before: draft.value,
        after: draft.draftValue,
        draftGroup: draft.draftGroup,
        createdAt: now,
      })),
    );
    return { published: drafts.length, changeSet: created };
  });
}
