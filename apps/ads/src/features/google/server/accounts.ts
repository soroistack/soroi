import type { GoogleLogin } from "~/features/google/server/schema";
import type { Currency } from "~/features/money/money";
import type { DbOrTx } from "~/platform/db";
import { TRPCError } from "@trpc/server";
import { and, eq, ne } from "drizzle-orm";
import { adAccount } from "~/features/accounts/server/schema";
import { monthBudget } from "~/features/budget/server/schema";
import { accessibleCustomers, search } from "~/features/google/server/ads-api";
import { dropUnusedLogin, findLogin } from "~/features/google/server/logins";
import { CURRENCIES } from "~/features/money/money";

type CustomerFields = {
  id: string;
  descriptiveName?: string;
  currencyCode: string;
  timeZone: string;
  manager?: boolean;
  status?: string;
};

const fields = (resource: string) =>
  ["id", "descriptive_name", "currency_code", "time_zone", "manager", "status"]
    .map((field) => `${resource}.${field}`)
    .join(", ");

const hyphened = (id: string) =>
  id.replace(/^(\d{3})(\d{3})(\d{4})$/, "$1-$2-$3");

const digits = (externalId: string) => externalId.replaceAll("-", "");

async function customersUnder(
  db: DbOrTx,
  login: GoogleLogin,
  id: string,
): Promise<(CustomerFields & { loginCustomerId: string | null })[]> {
  const [own] = await search<{ customer: CustomerFields }>(
    db,
    login,
    { id, loginCustomerId: null },
    `SELECT ${fields("customer")} FROM customer`,
  );
  if (!own) return [];
  if (!own.customer.manager)
    return [{ ...own.customer, loginCustomerId: null }];
  const clients = await search<{ customerClient: CustomerFields }>(
    db,
    login,
    { id, loginCustomerId: id },
    `SELECT ${fields("customer_client")} FROM customer_client WHERE customer_client.manager = FALSE`,
  );
  return clients.map((row) => ({ ...row.customerClient, loginCustomerId: id }));
}

async function customersOf(db: DbOrTx, login: GoogleLogin) {
  const ids = await accessibleCustomers(db, login);
  const answers = await Promise.allSettled(
    ids.map((id) => customersUnder(db, login, id)),
  );
  const found = answers.flatMap((answer) =>
    answer.status === "fulfilled" ? answer.value : [],
  );
  const failed = answers.find((answer) => answer.status === "rejected");
  if (found.length === 0 && failed) throw failed.reason;
  const direct = found.filter((row) => row.loginCustomerId === null);
  const managed = found.filter((row) => row.loginCustomerId !== null);
  const byId = new Map(
    [...managed, ...direct]
      .filter((row) => row.status === "ENABLED")
      .map((row) => [String(row.id), row]),
  );
  return [...byId.values()].map((row) => ({
    externalId: hyphened(String(row.id)),
    name: row.descriptiveName || hyphened(String(row.id)),
    currency: row.currencyCode,
    timeZone: row.timeZone,
    loginCustomerId: row.loginCustomerId,
  }));
}

export async function googleChoices(
  db: DbOrTx,
  workspaceId: string,
  loginId: string,
) {
  const login = await findLogin(db, workspaceId, loginId);
  const [customers, connected] = await Promise.all([
    customersOf(db, login),
    db
      .select({ externalId: adAccount.externalId })
      .from(adAccount)
      .where(eq(adAccount.googleLoginId, login.id)),
  ]);
  return {
    email: login.email,
    accounts: customers
      .map(({ externalId, name, currency }) => ({
        externalId,
        name,
        currency,
        connected: connected.some((row) => row.externalId === externalId),
      }))
      .sort((a, b) => a.name.localeCompare(b.name)),
  };
}

export async function connectGoogleAccount(
  db: DbOrTx,
  input: {
    workspaceId: string;
    userId: string;
    loginId: string;
    externalId: string;
  },
) {
  const { workspaceId, userId, externalId } = input;
  const login = await findLogin(db, workspaceId, input.loginId);
  const customer = (await customersOf(db, login)).find(
    (row) => row.externalId === externalId,
  );
  if (!customer) {
    throw new TRPCError({
      code: "NOT_FOUND",
      message: "This Google sign-in has no such ad account.",
    });
  }
  const currency = customer.currency as Currency;
  if (!CURRENCIES.includes(currency)) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: `${customer.name} bills in ${currency}. Soroi Ads does not know this currency yet.`,
    });
  }
  const replaced = await db.transaction(async (tx) => {
    await tx
      .insert(monthBudget)
      .values({ workspaceId, currency, updatedBy: userId })
      .onConflictDoNothing();
    await tx
      .select({ workspaceId: monthBudget.workspaceId })
      .from(monthBudget)
      .where(eq(monthBudget.workspaceId, workspaceId))
      .for("update");
    const [other] = await tx
      .select({ currency: adAccount.currency })
      .from(adAccount)
      .where(
        and(
          eq(adAccount.workspaceId, workspaceId),
          ne(adAccount.currency, currency),
        ),
      )
      .limit(1);
    if (other) {
      throw new TRPCError({
        code: "BAD_REQUEST",
        message: `${customer.name} bills in ${currency}, but this workspace already has ad accounts in ${other.currency}. Connect it in another workspace.`,
      });
    }
    await tx
      .update(monthBudget)
      .set({ currency })
      .where(eq(monthBudget.workspaceId, workspaceId));
    const own = and(
      eq(adAccount.workspaceId, workspaceId),
      eq(adAccount.platform, "google"),
      eq(adAccount.externalId, externalId),
    );
    const [before] = await tx
      .select({ googleLoginId: adAccount.googleLoginId })
      .from(adAccount)
      .where(own);
    const values = {
      name: customer.name,
      currency,
      timeZone: customer.timeZone,
      googleLoginId: login.id,
      loginCustomerId: customer.loginCustomerId,
      connectedBy: userId,
    };
    if (before) await tx.update(adAccount).set(values).where(own);
    else
      await tx.insert(adAccount).values({
        ...values,
        workspaceId,
        platform: "google",
        externalId,
        demo: false,
      });
    return before?.googleLoginId ?? null;
  });
  if (replaced && replaced !== login.id) await dropUnusedLogin(db, replaced);
}

export async function googleCustomer(
  db: DbOrTx,
  account: typeof adAccount.$inferSelect,
) {
  return {
    login: await findLogin(db, account.workspaceId, account.googleLoginId!),
    customer: {
      id: digits(account.externalId),
      loginCustomerId: account.loginCustomerId,
    },
  };
}
