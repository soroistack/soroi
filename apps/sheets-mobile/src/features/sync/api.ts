import type { Account } from "~/features/account/account";
import type { ServerWorkbook, Workbook } from "~/features/book/model";
import type { Remote, Summary } from "~/features/sync/plan";
import { cellList } from "~/features/book/model";

// The Sheets web API: tRPC over HTTP with superjson bodies, as the desktop app calls it. Every request
// carries the phone's token (`ss_…`, bound to one workspace) as `Authorization: Bearer`.

const SIGNED_OUT = "Sign in again.";

function signedOutError() {
  return Object.assign(new Error(SIGNED_OUT), { signedOut: true });
}

/** True when the server refused the token: it expired, was revoked, or the workspace is gone. */
export function isSignedOut(error: unknown) {
  return error instanceof Error && "signedOut" in error;
}

type TrpcAnswer = {
  result?: { data?: { json?: unknown } };
  error?: { json?: { message?: string; data?: { code?: string } } };
};

async function read(res: Response) {
  if (res.status === 401) throw signedOutError();
  const body = (await res.json().catch(() => null)) as TrpcAnswer | null;
  if (!body) throw new Error(`The server answered ${res.status}.`);
  if (body.error) {
    const code = body.error.json?.data?.code;
    if (code === "UNAUTHORIZED" || code === "FORBIDDEN") throw signedOutError();
    throw new Error(body.error.json?.message ?? "The request failed.");
  }
  return body.result?.data?.json;
}

export function remoteFor(account: Account): Remote {
  const headers = { Authorization: `Bearer ${account.token}` };

  async function query(path: string, input?: unknown) {
    const search =
      input === undefined
        ? ""
        : `?input=${encodeURIComponent(JSON.stringify({ json: input }))}`;
    return read(
      await fetch(`${account.base}/api/trpc/${path}${search}`, { headers }),
    );
  }

  async function mutate(path: string, input: unknown) {
    return read(
      await fetch(`${account.base}/api/trpc/${path}`, {
        method: "POST",
        headers: { ...headers, "Content-Type": "application/json" },
        body: JSON.stringify({ json: input }),
      }),
    );
  }

  return {
    async list() {
      return ((await query("workbooks.list")) ?? []) as Summary[];
    },
    async get(id) {
      return (await query("workbooks.get", {
        workbookId: id,
      })) as ServerWorkbook;
    },
    async put(book: Workbook, base) {
      const answer = (await mutate("workbooks.put", {
        id: book.id,
        title: book.title,
        base,
        tabs: book.tabs.map((tab) => ({
          id: tab.id,
          name: tab.name,
          colWidths: tab.colWidths,
          cells: cellList(tab.cells),
        })),
      })) as { ok: boolean; updatedAt: string | null };
      return answer.ok ? answer.updatedAt : null;
    },
    async delete(id) {
      try {
        await mutate("workbooks.delete", { workbookId: id });
      } catch (error) {
        // Already gone on the server.
        if (error instanceof Error && /not found/i.test(error.message)) return;
        throw error;
      }
    },
  };
}
