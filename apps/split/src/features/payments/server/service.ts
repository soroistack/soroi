import type { Actor } from "~/features/groups/server/service";
import type { MethodKind } from "~/features/payments/pay-details";
import type { DbOrTx } from "~/platform/db";
import { TRPCError } from "@trpc/server";
import { and, asc, desc, eq, gt, inArray, ne, sql } from "drizzle-orm";
import { getGroup } from "~/features/entries/server/service";
import { group, person } from "~/features/groups/server/schema";
import { memberName, requireGroup } from "~/features/groups/server/service";
import { authUser } from "~/features/members/server/auth-tables";
import { formatMoney } from "~/features/money/amount";
import {
  checkMethod,
  KIND_LABEL,
  methodShort,
} from "~/features/payments/pay-details";
import {
  detailsRequest,
  groupMethod,
  paymentLog,
  paymentMethod,
} from "~/features/payments/server/schema";
import { escapeHtml, sendEmail } from "~/platform/email";
import { env } from "~/platform/env";

export type MethodInput = {
  id?: string;
  kind: MethodKind;
  value: string;
  holder?: string;
  isDefault?: boolean;
};

export const MAX_METHODS = 10;
// A debtor can ask the same person once a day per group.
const REQUEST_EVERY_MS = 24 * 60 * 60 * 1000;

const badRequest = (message: string) =>
  new TRPCError({ code: "BAD_REQUEST", message });
const methodNotFound = () =>
  new TRPCError({ code: "NOT_FOUND", message: "Payment method not found." });

const columns = {
  id: paymentMethod.id,
  kind: paymentMethod.kind,
  value: paymentMethod.value,
  holder: paymentMethod.holder,
  isDefault: paymentMethod.isDefault,
};

type Method = {
  id: string;
  kind: MethodKind;
  value: string;
  holder: string;
  isDefault: boolean;
};

const describe = (method: Pick<Method, "kind" | "value">) =>
  `${KIND_LABEL[method.kind]} ${methodShort(method.kind, method.value)}`;

function myMethods(db: DbOrTx, userId: string) {
  return db
    .select(columns)
    .from(paymentMethod)
    .where(eq(paymentMethod.userId, userId))
    .orderBy(desc(paymentMethod.isDefault), asc(paymentMethod.createdAt));
}

// Mails the owner after every change, so a stolen session cannot quietly swap the IBAN.
async function notifyChange(db: DbOrTx, actor: Actor, text: string) {
  const [user] = await db
    .select({ email: authUser.email })
    .from(authUser)
    .where(eq(authUser.id, actor.userId));
  if (!user) return;
  const url = `${env.BASE_URL}/details`;
  const via = actor.via ? ` through ${actor.via}` : "";
  await sendEmail({
    to: user.email,
    subject: "Your Soroi Split payment details changed",
    text: `Your payment details in Soroi Split changed${via}: ${text}.\n\nPeople in your groups pay you with these details. If you did not make this change, open ${url}, remove what you do not know and change your Soroi password.`,
    html: `<p>Your payment details in Soroi Split changed${escapeHtml(via)}: <strong>${escapeHtml(text)}</strong>.</p><p>People in your groups pay you with these details. If you did not make this change, <a href="${escapeHtml(url)}">open your payment details</a>, remove what you do not know and change your Soroi password.</p>`,
  }).catch(() => false);
}

async function logChange(db: DbOrTx, actor: Actor, text: string) {
  await db
    .insert(paymentLog)
    .values({ userId: actor.userId, text, via: actor.via ?? null });
}

// Requests to the viewer count only while they have no way to get paid.
async function openRequests(db: DbOrTx, userId: string) {
  return db
    .select({
      groupId: detailsRequest.groupId,
      groupName: group.name,
      fromName: sql<string>`coalesce(nullif(${authUser.name}, ''), ${authUser.email}, 'Someone')`,
      createdAt: detailsRequest.createdAt,
    })
    .from(detailsRequest)
    .innerJoin(group, eq(group.id, detailsRequest.groupId))
    .leftJoin(authUser, eq(authUser.id, detailsRequest.fromUserId))
    .where(eq(detailsRequest.toUserId, userId))
    .orderBy(desc(detailsRequest.createdAt))
    .limit(20);
}

// The viewer's own methods in full, the recent changes, and who asked for details.
export async function getMine(db: DbOrTx, actor: Actor) {
  const [methods, log] = await Promise.all([
    myMethods(db, actor.userId),
    db
      .select({
        id: paymentLog.id,
        text: paymentLog.text,
        via: paymentLog.via,
        createdAt: paymentLog.createdAt,
      })
      .from(paymentLog)
      .where(eq(paymentLog.userId, actor.userId))
      .orderBy(desc(paymentLog.createdAt))
      .limit(20),
  ]);
  const choices = await db
    .select({ groupId: groupMethod.groupId, methodId: groupMethod.methodId })
    .from(groupMethod)
    .where(eq(groupMethod.userId, actor.userId));
  return {
    methods,
    log,
    requests: methods.length ? [] : await openRequests(db, actor.userId),
    groupChoices: choices,
  };
}

export async function saveMethod(db: DbOrTx, actor: Actor, input: MethodInput) {
  const checked = checkMethod(input.kind, input.value, input.holder ?? "");
  if (!checked.ok) throw badRequest(checked.error);
  const text = await db.transaction(async (tx) => {
    const current = await tx
      .select(columns)
      .from(paymentMethod)
      .where(eq(paymentMethod.userId, actor.userId))
      .for("update");
    const before = input.id
      ? current.find((item) => item.id === input.id)
      : undefined;
    if (input.id && !before) throw methodNotFound();
    if (!before && current.length >= MAX_METHODS)
      throw badRequest(`You can save up to ${MAX_METHODS} payment methods.`);
    const twin = current.find(
      (item) =>
        item.id !== input.id &&
        item.kind === input.kind &&
        item.value === checked.value,
    );
    if (twin) throw badRequest(`You have saved ${describe(twin)} already.`);
    const makeDefault =
      current.length === 0 ||
      (current.length === 1 && before !== undefined) ||
      input.isDefault === true;
    if (makeDefault)
      await tx
        .update(paymentMethod)
        .set({ isDefault: false })
        .where(
          and(
            eq(paymentMethod.userId, actor.userId),
            eq(paymentMethod.isDefault, true),
          ),
        );
    const values = {
      kind: input.kind,
      value: checked.value,
      holder: checked.holder,
      updatedAt: new Date(),
      ...(makeDefault ? { isDefault: true } : {}),
    };
    const after = { kind: input.kind, value: checked.value };
    let text: string;
    if (before) {
      await tx
        .update(paymentMethod)
        .set(values)
        .where(eq(paymentMethod.id, before.id));
      const lines: string[] = [];
      if (before.kind !== after.kind || before.value !== after.value)
        lines.push(`changed ${describe(before)} to ${describe(after)}`);
      if (before.holder !== checked.holder)
        lines.push(
          `changed the account holder of ${describe(after)} to ${checked.holder}`,
        );
      if (makeDefault && !before.isDefault)
        lines.push(`made ${describe(after)} the default`);
      if (!lines.length) return null;
      text = lines.join(", ");
    } else {
      await tx
        .insert(paymentMethod)
        .values({ ...values, userId: actor.userId });
      text = `added ${describe(after)}`;
      if (checked.holder) text += ` for ${checked.holder}`;
    }
    await logChange(tx, actor, text);
    return text;
  });
  if (text) await notifyChange(db, actor, text);
}

export async function removeMethod(db: DbOrTx, actor: Actor, id: string) {
  const text = await db.transaction(async (tx) => {
    const [removed] = await tx
      .delete(paymentMethod)
      .where(
        and(eq(paymentMethod.id, id), eq(paymentMethod.userId, actor.userId)),
      )
      .returning(columns);
    if (!removed) throw methodNotFound();
    // The default goes to the oldest method left, so groups still show one first.
    if (removed.isDefault) {
      const [next] = await tx
        .select({ id: paymentMethod.id })
        .from(paymentMethod)
        .where(eq(paymentMethod.userId, actor.userId))
        .orderBy(asc(paymentMethod.createdAt))
        .limit(1);
      if (next)
        await tx
          .update(paymentMethod)
          .set({ isDefault: true })
          .where(eq(paymentMethod.id, next.id));
    }
    const text = `removed ${describe(removed)}`;
    await logChange(tx, actor, text);
    return text;
  });
  await notifyChange(db, actor, text);
}

export async function setDefaultMethod(db: DbOrTx, actor: Actor, id: string) {
  const text = await db.transaction(async (tx) => {
    const [method] = await tx
      .select(columns)
      .from(paymentMethod)
      .where(
        and(eq(paymentMethod.id, id), eq(paymentMethod.userId, actor.userId)),
      )
      .for("update");
    if (!method) throw methodNotFound();
    if (method.isDefault) return null;
    await tx
      .update(paymentMethod)
      .set({ isDefault: false })
      .where(
        and(
          eq(paymentMethod.userId, actor.userId),
          ne(paymentMethod.id, id),
          eq(paymentMethod.isDefault, true),
        ),
      );
    await tx
      .update(paymentMethod)
      .set({ isDefault: true, updatedAt: new Date() })
      .where(eq(paymentMethod.id, id));
    const text = `made ${describe(method)} the default`;
    await logChange(tx, actor, text);
    return text;
  });
  if (text) await notifyChange(db, actor, text);
}

// methodId null shows every method in the group again, the default first.
export async function setGroupMethod(
  db: DbOrTx,
  actor: Actor,
  groupId: string,
  methodId: string | null,
) {
  const row = await requireGroup(db, actor, groupId);
  if (methodId === null) {
    await db
      .delete(groupMethod)
      .where(
        and(
          eq(groupMethod.groupId, groupId),
          eq(groupMethod.userId, actor.userId),
        ),
      );
    await logChange(db, actor, `set ${row.name} to show every method`);
    return;
  }
  const [method] = await db
    .select(columns)
    .from(paymentMethod)
    .where(
      and(
        eq(paymentMethod.id, methodId),
        eq(paymentMethod.userId, actor.userId),
      ),
    );
  if (!method) throw methodNotFound();
  await db
    .insert(groupMethod)
    .values({ groupId, userId: actor.userId, methodId })
    .onConflictDoUpdate({
      target: [groupMethod.groupId, groupMethod.userId],
      set: { methodId },
    });
  await logChange(
    db,
    actor,
    `set ${row.name} to show only ${describe(method)}`,
  );
}

// What each linked person shows in one group: their chosen method, else all of them with the default first.
// Callers must have checked that the viewer is in the group.
export async function methodsInGroup(
  db: DbOrTx,
  groupId: string,
  userIds: string[],
) {
  const shown = new Map<string, Method[]>();
  if (!userIds.length) return shown;
  const [methods, choices] = await Promise.all([
    db
      .select({ ...columns, userId: paymentMethod.userId })
      .from(paymentMethod)
      .where(inArray(paymentMethod.userId, userIds))
      .orderBy(desc(paymentMethod.isDefault), asc(paymentMethod.createdAt)),
    db
      .select({ userId: groupMethod.userId, methodId: groupMethod.methodId })
      .from(groupMethod)
      .where(
        and(
          eq(groupMethod.groupId, groupId),
          inArray(groupMethod.userId, userIds),
        ),
      ),
  ]);
  const chosen = new Map(choices.map((row) => [row.userId, row.methodId]));
  for (const { userId, ...method } of methods) {
    const only = chosen.get(userId);
    if (only && only !== method.id) continue;
    shown.set(userId, [...(shown.get(userId) ?? []), method]);
  }
  return shown;
}

// The labels the group page shows for each linked person: masked, so lists never show a full IBAN.
export async function payLabels(
  db: DbOrTx,
  actor: Actor,
  groupId: string,
  userIds: string[],
) {
  const [shown, asked] = await Promise.all([
    methodsInGroup(db, groupId, userIds),
    db
      .select({ toUserId: detailsRequest.toUserId })
      .from(detailsRequest)
      .where(
        and(
          eq(detailsRequest.groupId, groupId),
          eq(detailsRequest.fromUserId, actor.userId),
          gt(detailsRequest.createdAt, new Date(Date.now() - REQUEST_EVERY_MS)),
        ),
      ),
  ]);
  return {
    labels: new Map(
      [...shown].map(([userId, methods]) => [
        userId,
        methods.map((item) => methodShort(item.kind, item.value)),
      ]),
    ),
    requested: new Set(asked.map((row) => row.toUserId)),
  };
}

async function personInGroup(
  db: DbOrTx,
  actor: Actor,
  groupId: string,
  personId: string,
) {
  await requireGroup(db, actor, groupId);
  const [row] = await db
    .select({
      id: person.id,
      name: person.name,
      userId: person.userId,
      email: person.email,
    })
    .from(person)
    .where(and(eq(person.id, personId), eq(person.groupId, groupId)));
  if (!row)
    throw new TRPCError({ code: "NOT_FOUND", message: "Person not found." });
  return row;
}

// The full details of one person, for the pay screen. Only someone in the same group gets them.
export async function detailsFor(
  db: DbOrTx,
  actor: Actor,
  groupId: string,
  personId: string,
) {
  const row = await personInGroup(db, actor, groupId, personId);
  if (!row.userId)
    return {
      personId: row.id,
      name: row.name,
      status: row.email ? ("invited" as const) : ("guest" as const),
      methods: [] as Method[],
    };
  const methods =
    (await methodsInGroup(db, groupId, [row.userId])).get(row.userId) ?? [];
  return {
    personId: row.id,
    name: row.name,
    status: methods.length ? ("ready" as const) : ("none" as const),
    methods,
  };
}

// A debtor asks someone with no details to add them. It e-mails them once a day at most.
export async function requestDetails(
  db: DbOrTx,
  actor: Actor,
  groupId: string,
  personId: string,
): Promise<{ sent: boolean }> {
  const row = await personInGroup(db, actor, groupId, personId);
  if (!row.userId)
    throw badRequest(`${row.name} has no Soroi account to add details to.`);
  if (row.userId === actor.userId)
    throw badRequest("Add your own details on the payment details page.");
  const [method] = await db
    .select({ id: paymentMethod.id })
    .from(paymentMethod)
    .where(eq(paymentMethod.userId, row.userId))
    .limit(1);
  if (method) throw badRequest(`${row.name} has payment details now.`);
  const [last] = await db
    .select({ createdAt: detailsRequest.createdAt })
    .from(detailsRequest)
    .where(
      and(
        eq(detailsRequest.groupId, groupId),
        eq(detailsRequest.fromUserId, actor.userId),
        eq(detailsRequest.toUserId, row.userId),
      ),
    );
  if (last && Date.now() - last.createdAt.getTime() < REQUEST_EVERY_MS)
    return { sent: false };
  await db
    .insert(detailsRequest)
    .values({ groupId, fromUserId: actor.userId, toUserId: row.userId })
    .onConflictDoUpdate({
      target: [
        detailsRequest.groupId,
        detailsRequest.fromUserId,
        detailsRequest.toUserId,
      ],
      set: { createdAt: new Date() },
    });

  const data = await getGroup(db, actor, groupId);
  const me = data.people.find((item) => item.isYou);
  const owed = data.plan.find(
    (move) => move.from === me?.id && move.to === row.id,
  );
  const [target] = await db
    .select({ email: authUser.email })
    .from(authUser)
    .where(eq(authUser.id, row.userId));
  if (!target) return { sent: false };
  const asker = await memberName(db, actor.userId);
  const amount = owed ? ` ${formatMoney(owed.amount, data.currency)}` : "";
  const url = `${env.BASE_URL}/details`;
  const sent = await sendEmail({
    to: target.email,
    subject: `${asker} wants to pay you back${amount}`,
    text: `${asker} wants to pay you back${amount} in "${data.name}" on Soroi Split, but you have no payment details yet.\n\nAdd your IBAN or a Revolut, PayPal or Wise link:\n${url}\n\nOnly people in your groups see them.`,
    html: `<p>${escapeHtml(asker)} wants to pay you back${escapeHtml(amount)} in <strong>${escapeHtml(data.name)}</strong> on Soroi Split, but you have no payment details yet.</p><p><a href="${escapeHtml(url)}">Add your IBAN or a Revolut, PayPal or Wise link</a>. Only people in your groups see them.</p>`,
  }).catch(() => false);
  return { sent };
}
