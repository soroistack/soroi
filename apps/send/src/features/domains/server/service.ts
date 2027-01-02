import { randomBytes } from "node:crypto";
import type { DomainRow, RecordState } from "~/features/domains/server/schema";
import type { Actor } from "~/platform/actor";
import type { Db, DbOrTx } from "~/platform/db";
import { TRPCError } from "@trpc/server";
import { and, asc, eq, gt, isNotNull, isNull, lt, ne, or } from "drizzle-orm";
import { readOwnRecords } from "~/features/domains/server/dns";
import { domain } from "~/features/domains/server/schema";
import { normalizeDomain } from "~/features/emails/server/address";
import { mayUseSend } from "~/features/limits/server/allowed-workspaces";
import { receivingReady, ses, sesReady } from "~/features/ses/server/ses";
import { returnPathDomain } from "~/features/ses/server/ses-contract";
import { requireAdmin } from "~/platform/actor";
import { env } from "~/platform/env";

const MAX_DOMAINS = 20;

const proofValue = (row: Pick<DomainRow, "proofToken">) =>
  `soroi-send=${row.proofToken}`;

export type DnsRecord = {
  purpose: string;
  type: "TXT" | "CNAME" | "MX";
  name: string;
  value: string;
  priority?: number;
  required: boolean;
  state: RecordState;
};

export function domainRecords(row: DomainRow): DnsRecord[] {
  const found = (value: boolean): RecordState => (value ? "found" : "pending");
  const returnPath = returnPathDomain(row.name);
  return [
    {
      purpose: "Ownership",
      type: "TXT",
      name: `_soroi-send.${row.name}`,
      value: proofValue(row),
      required: true,
      state: found(row.proofFound),
    },
    ...row.dkimTokens.map((token) => ({
      purpose: "Signature",
      type: "CNAME" as const,
      name: `${token}._domainkey.${row.name}`,
      value: `${token}.${row.dkimZone}`,
      required: true,
      state: row.dkimState,
    })),
    {
      purpose: "Bounces",
      type: "MX",
      name: returnPath,
      value: `feedback-smtp.${env.SES_REGION}.amazonses.com`,
      priority: 10,
      required: false,
      state: row.mailFromState,
    },
    {
      purpose: "Sender",
      type: "TXT",
      name: returnPath,
      value: "v=spf1 include:amazonses.com ~all",
      required: false,
      state: found(row.spfFound),
    },
    {
      purpose: "Policy",
      type: "TXT",
      name: `_dmarc.${row.name}`,
      value: "v=DMARC1; p=none;",
      required: false,
      state: found(row.dmarcFound),
    },
  ];
}

function receivingRecord(row: DomainRow) {
  return {
    type: "MX",
    name: `in.${row.name}`,
    value: `inbound-smtp.${env.SES_REGION}.amazonaws.com`,
    priority: 10,
  };
}

export function domainView(row: DomainRow) {
  return {
    id: row.id,
    name: row.name,
    confirmedAt: row.confirmedAt,
    checkedAt: row.checkedAt,
    createdAt: row.createdAt,
    records: domainRecords(row),
    receiving: receivingReady ? receivingRecord(row) : null,
  };
}

export type DomainView = ReturnType<typeof domainView>;

export async function listDomains(db: DbOrTx, actor: Actor) {
  const rows = await db
    .select()
    .from(domain)
    .where(eq(domain.workspaceId, actor.workspaceId))
    .orderBy(asc(domain.name));
  return rows.map(domainView);
}

async function findDomain(db: DbOrTx, actor: Actor, id: string) {
  const [row] = await db
    .select()
    .from(domain)
    .where(and(eq(domain.id, id), eq(domain.workspaceId, actor.workspaceId)));
  if (!row) {
    throw new TRPCError({ code: "NOT_FOUND", message: "No such domain." });
  }
  return row;
}

export async function getDomain(db: DbOrTx, actor: Actor, id: string) {
  return domainView(await findDomain(db, actor, id));
}

/** True while the workspace may send from exactly this domain. */
export async function isConfirmedDomain(
  db: DbOrTx,
  workspaceId: string,
  name: string,
) {
  const [row] = await db
    .select({ id: domain.id })
    .from(domain)
    .where(
      and(
        eq(domain.workspaceId, workspaceId),
        eq(domain.name, name),
        isNotNull(domain.confirmedAt),
      ),
    );
  return Boolean(row);
}

export async function addDomain(db: Db, actor: Actor, input: string) {
  requireAdmin(actor);
  if (!mayUseSend(actor.workspaceId) || !sesReady) {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "Sending is not open for this workspace yet.",
    });
  }
  const name = normalizeDomain(input);
  if (!name) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "Give a domain, like example.com or mail.example.com.",
    });
  }
  const own = await listDomains(db, actor);
  if (own.some((item) => item.name === name)) {
    throw new TRPCError({
      code: "CONFLICT",
      message: `${name} is in the list already.`,
    });
  }
  if (own.length >= MAX_DOMAINS) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: `A workspace has at most ${MAX_DOMAINS} domains.`,
    });
  }
  const identity = await ses.addDomain(name);
  const [row] = await db
    .insert(domain)
    .values({
      workspaceId: actor.workspaceId,
      name,
      proofToken: randomBytes(18).toString("base64url"),
      dkimTokens: identity.dkimTokens,
      dkimZone: identity.dkimZone,
      createdBy: actor.userId,
    })
    .returning();
  return domainView(row!);
}

// A domain can move to a new owner. The new owner takes it over once the TXT record of the
// workspace that holds it is gone. While that record stands, nobody else gets the domain.
async function releaseFromOthers(db: DbOrTx, row: DomainRow) {
  const [holder] = await db
    .select()
    .from(domain)
    .where(
      and(
        eq(domain.name, row.name),
        ne(domain.id, row.id),
        isNotNull(domain.confirmedAt),
      ),
    );
  if (!holder) return;
  const theirs = await readOwnRecords(holder.name, proofValue(holder));
  if (theirs.proofFound !== false) {
    throw new TRPCError({
      code: "CONFLICT",
      message: `Another workspace sends from ${row.name}. Remove its _soroi-send record from the DNS first, then check again.`,
    });
  }
  await db
    .update(domain)
    .set({ confirmedAt: null, proofFound: false })
    .where(eq(domain.id, holder.id));
}

/**
 * Reads the DNS records again and confirms the domain, or takes the confirmation back.
 * SES only knows that somebody set the DKIM records, so the TXT record of this workspace must
 * be there too before the first confirmation.
 */
async function refreshDomain(db: Db, row: DomainRow) {
  const [own, identity] = await Promise.all([
    readOwnRecords(row.name, proofValue(row)),
    ses.readDomain(row.name),
  ]);
  const proofFound = own.proofFound ?? row.proofFound;
  const confirmed = row.confirmedAt
    ? identity?.sendingAllowed === true
    : proofFound &&
      identity?.sendingAllowed === true &&
      identity.dkimState === "found";
  return db.transaction(async (tx) => {
    if (confirmed && !row.confirmedAt) await releaseFromOthers(tx, row);
    const [saved] = await tx
      .update(domain)
      .set({
        proofFound,
        dmarcFound: own.dmarcFound ?? row.dmarcFound,
        spfFound: own.spfFound ?? row.spfFound,
        dkimState: identity?.dkimState ?? "failed",
        mailFromState: identity?.mailFromState ?? "failed",
        confirmedAt: confirmed ? (row.confirmedAt ?? new Date()) : null,
        checkedAt: new Date(),
      })
      .where(eq(domain.id, row.id))
      .returning();
    return saved ?? row;
  });
}

export async function checkDomain(db: Db, actor: Actor, id: string) {
  requireAdmin(actor);
  return domainView(await refreshDomain(db, await findDomain(db, actor, id)));
}

export async function removeDomain(db: Db, actor: Actor, id: string) {
  requireAdmin(actor);
  const row = await findDomain(db, actor, id);
  await db.delete(domain).where(eq(domain.id, row.id));
  const [other] = await db
    .select({ id: domain.id })
    .from(domain)
    .where(eq(domain.name, row.name));
  // SES keeps one entry per domain for all workspaces.
  if (!other) await ses.removeDomain(row.name);
}

const PENDING_EVERY_MS = 10 * 60_000;
const CONFIRMED_EVERY_MS = 24 * 3_600_000;
const GIVE_UP_DAYS = 14;

/** Checks waiting domains every 10 minutes for 14 days, and confirmed ones once a day. */
export async function recheckDomains(db: Db) {
  const ago = (ms: number) => new Date(Date.now() - ms);
  const due = await db
    .select()
    .from(domain)
    .where(
      or(
        and(
          isNull(domain.confirmedAt),
          gt(domain.createdAt, ago(GIVE_UP_DAYS * 86_400_000)),
          or(
            isNull(domain.checkedAt),
            lt(domain.checkedAt, ago(PENDING_EVERY_MS)),
          ),
        ),
        and(
          isNotNull(domain.confirmedAt),
          lt(domain.checkedAt, ago(CONFIRMED_EVERY_MS)),
        ),
      ),
    )
    .orderBy(asc(domain.checkedAt))
    .limit(20);
  for (const row of due) {
    try {
      await refreshDomain(db, row);
    } catch (error) {
      if (!(error instanceof TRPCError))
        console.error(`Checking ${row.name} failed`, error);
      await db
        .update(domain)
        .set({ checkedAt: new Date() })
        .where(eq(domain.id, row.id));
    }
  }
}
