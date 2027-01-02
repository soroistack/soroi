import { randomUUID } from "node:crypto";
import type { GoogleLogin } from "~/features/google/server/schema";
import type { DbOrTx } from "~/platform/db";
import { openText, sealText } from "@soroi/encryption";
import { TRPCError } from "@trpc/server";
import { and, eq } from "drizzle-orm";
import { adAccount } from "~/features/accounts/server/schema";
import { googleUrl } from "~/features/google/server/hosts";
import { googleLogin } from "~/features/google/server/schema";
import { keys } from "~/platform/encryption";
import { env } from "~/platform/env";

const COLUMN = "ads.google_login.refresh_token";
const TIMEOUT = 15_000;

const accessTokens = new Map<
  string,
  { token: Promise<string>; until: number }
>();

export const forgetAccessToken = (loginId: string) =>
  accessTokens.delete(loginId);

export async function saveLogin(
  db: DbOrTx,
  input: { workspaceId: string; email: string; refreshToken: string },
) {
  const own = and(
    eq(googleLogin.workspaceId, input.workspaceId),
    eq(googleLogin.email, input.email),
  );
  return db.transaction(async (tx) => {
    const [known] = await tx
      .select({ id: googleLogin.id })
      .from(googleLogin)
      .where(own)
      .for("update");
    const id = known?.id ?? randomUUID();
    const refreshToken = sealText(keys, COLUMN, id, input.refreshToken);
    if (known) {
      await tx
        .update(googleLogin)
        .set({ refreshToken, lostAt: null })
        .where(eq(googleLogin.id, id));
      forgetAccessToken(id);
    } else {
      await tx.insert(googleLogin).values({
        id,
        workspaceId: input.workspaceId,
        email: input.email,
        refreshToken,
      });
    }
    return id;
  });
}

export async function findLogin(
  db: DbOrTx,
  workspaceId: string,
  loginId: string,
) {
  const [found] = await db
    .select()
    .from(googleLogin)
    .where(
      and(
        eq(googleLogin.id, loginId),
        eq(googleLogin.workspaceId, workspaceId),
      ),
    );
  if (!found) {
    throw new TRPCError({
      code: "NOT_FOUND",
      message: "This Google sign-in is gone. Connect Google Ads again.",
    });
  }
  return found;
}

async function refresh(db: DbOrTx, login: GoogleLogin) {
  const response = await fetch(
    googleUrl("https://oauth2.googleapis.com/token"),
    {
      method: "POST",
      body: new URLSearchParams({
        client_id: env.GOOGLE_CLIENT_ID ?? "",
        client_secret: env.GOOGLE_CLIENT_SECRET ?? "",
        refresh_token: openText(keys, COLUMN, login.id, login.refreshToken),
        grant_type: "refresh_token",
      }),
      signal: AbortSignal.timeout(TIMEOUT),
    },
  ).catch(() => null);
  const answer = (await response?.json().catch(() => null)) as {
    access_token?: string;
    expires_in?: number;
    error?: string;
  } | null;
  if (answer?.error === "invalid_grant") {
    await db
      .update(googleLogin)
      .set({ lostAt: new Date() })
      .where(eq(googleLogin.id, login.id));
    throw lost();
  }
  if (!response?.ok || !answer?.access_token) {
    console.error(
      `Google gave no access token: ${response?.status ?? "no answer"} ${answer?.error ?? ""}`,
    );
    throw new TRPCError({
      code: "BAD_GATEWAY",
      message: "Google does not answer now. Try again.",
    });
  }
  return {
    token: answer.access_token,
    seconds: answer.expires_in ?? 3600,
  };
}

const lost = () =>
  new TRPCError({
    code: "PRECONDITION_FAILED",
    message:
      "Google signed Soroi Ads out. Open Accounts and connect Google Ads again.",
  });

export async function accessToken(db: DbOrTx, login: GoogleLogin) {
  if (login.lostAt) throw lost();
  const cached = accessTokens.get(login.id);
  if (cached && cached.until > Date.now()) return cached.token;
  const entry = { token: Promise.resolve(""), until: Date.now() + TIMEOUT };
  entry.token = refresh(db, login).then(({ token, seconds }) => {
    entry.until = Date.now() + (seconds - 60) * 1000;
    return token;
  });
  accessTokens.set(login.id, entry);
  entry.token.catch(() => {
    if (accessTokens.get(login.id) === entry) forgetAccessToken(login.id);
  });
  return entry.token;
}

export async function dropUnusedLogin(db: DbOrTx, loginId: string) {
  const [used] = await db
    .select({ id: adAccount.id })
    .from(adAccount)
    .where(eq(adAccount.googleLoginId, loginId))
    .limit(1);
  if (used) return;
  const [dropped] = await db
    .delete(googleLogin)
    .where(eq(googleLogin.id, loginId))
    .returning();
  if (!dropped) return;
  forgetAccessToken(loginId);
  const [elsewhere] = await db
    .select({ id: googleLogin.id })
    .from(googleLogin)
    .where(eq(googleLogin.email, dropped.email))
    .limit(1);
  if (elsewhere) return;
  const answer = await fetch(
    googleUrl("https://oauth2.googleapis.com/revoke"),
    {
      method: "POST",
      body: new URLSearchParams({
        token: openText(keys, COLUMN, dropped.id, dropped.refreshToken),
      }),
      signal: AbortSignal.timeout(TIMEOUT),
    },
  ).catch(() => null);
  if (!answer?.ok)
    console.warn("Google did not confirm the end of the access.");
}
