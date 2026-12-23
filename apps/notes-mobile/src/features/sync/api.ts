import type { DocNode } from "~/features/doc/doc";
import type { PagePlan } from "~/features/plan/plan";
import { readPlan } from "~/features/plan/plan";

// The Soroi Notes web API: tRPC over HTTP with superjson bodies, and the file routes.
// Every request carries the phone's API token (`sn_…`) as `Authorization: Bearer`.

export type ApiErrorKind = "unauthorized" | "network" | "server";
export type ApiError = Error & { kind: ApiErrorKind };

export function apiError(kind: ApiErrorKind, message: string): ApiError {
  return Object.assign(new Error(message), { kind });
}

export function isApiError(
  error: unknown,
  kind?: ApiErrorKind,
): error is ApiError {
  return (
    error instanceof Error &&
    "kind" in error &&
    (kind === undefined || error.kind === kind)
  );
}

export type Summary = { id: string; title: string; updatedAt: string };

export type RemotePage = Summary & {
  doc: DocNode;
  shareId: string | null;
  plan: PagePlan | null;
};

export type ImageFile = { uri: string; mime: string; name: string };

export type Remote = {
  list(): Promise<Summary[]>;
  get(id: string): Promise<RemotePage>;
  create(title: string): Promise<Summary>;
  update(id: string, title: string, doc: DocNode): Promise<Summary>;
  /** Sets the date, reminder and task state. Null removes them. */
  setPlan(id: string, plan: PagePlan | null): Promise<void>;
  remove(id: string): Promise<void>;
  /** Uploads an image and returns its server source, like `/files/<id>`. */
  upload(file: ImageFile): Promise<string>;
};

type Json = Record<string, unknown>;

function str(v: unknown) {
  return typeof v === "string" ? v : "";
}

function summary(v: unknown): Summary {
  const o = (v ?? {}) as Json;
  return { id: str(o.id), title: str(o.title), updatedAt: str(o.updatedAt) };
}

/** Reads `{ result: { data: { json } } }` or `{ error: { json: { message, data: { code } } } }`. */
export function trpcResult(status: number, body: string): unknown {
  if (status === 401) throw apiError("unauthorized", "Sign in again.");
  let v: Json;
  try {
    v = JSON.parse(body) as Json;
  } catch {
    throw apiError("server", `The server answered ${status}.`);
  }
  if (v.error) {
    const e = ((v.error as Json).json ?? v.error ?? {}) as Json;
    if ((e.data as Json | undefined)?.code === "UNAUTHORIZED")
      throw apiError("unauthorized", "Sign in again.");
    throw apiError("server", str(e.message) || "The request failed.");
  }
  return ((v.result as Json | undefined)?.data as Json | undefined)?.json;
}

export function createApi(
  base: string,
  token: string,
  fetcher: typeof fetch = fetch,
): Remote {
  const root = base.replace(/\/+$/, "");
  const headers = { Authorization: `Bearer ${token}` };

  async function send(url: string, init: RequestInit) {
    let res: Response;
    try {
      res = await fetcher(url, {
        ...init,
        headers: { ...headers, ...init.headers },
      });
    } catch (error) {
      throw apiError(
        "network",
        error instanceof Error ? error.message : "No connection.",
      );
    }
    return trpcResult(res.status, await res.text());
  }

  const query = (path: string, input?: Json) =>
    send(
      `${root}/api/trpc/${path}${input ? `?input=${encodeURIComponent(JSON.stringify({ json: input }))}` : ""}`,
      { method: "GET" },
    );
  const mutate = (path: string, input: Json) =>
    send(`${root}/api/trpc/${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ json: input }),
    });

  return {
    async list() {
      const v = (await query("pages.list")) as Json | undefined;
      return Array.isArray(v?.pages) ? v.pages.map(summary) : [];
    },
    async get(id) {
      const v = (await query("pages.get", { pageId: id })) as Json | undefined;
      const p = (v?.page ?? {}) as Json;
      return {
        ...summary(p),
        doc: (p.doc as DocNode | undefined) ?? { type: "doc", content: [] },
        shareId: typeof p.shareId === "string" ? p.shareId : null,
        plan: readPlan(p.plan),
      };
    },
    async create(title) {
      return summary(await mutate("pages.create", { title }));
    },
    async update(id, title, doc) {
      return summary(await mutate("pages.update", { pageId: id, title, doc }));
    },
    async setPlan(id, plan) {
      await mutate("pages.setPlan", { pageId: id, plan });
    },
    async remove(id) {
      await mutate("pages.remove", { pageId: id });
    },
    async upload(file) {
      const form = new FormData();
      // React Native's FormData reads a file part from { uri, name, type }.
      form.append("file", {
        uri: file.uri,
        name: file.name,
        type: file.mime,
      } as unknown as Blob);
      let res: Response;
      try {
        res = await fetcher(`${root}/api/files`, {
          method: "POST",
          headers,
          body: form,
        });
      } catch (error) {
        throw apiError(
          "network",
          error instanceof Error ? error.message : "No connection.",
        );
      }
      if (res.status === 401) throw apiError("unauthorized", "Sign in again.");
      const v = (await res.json().catch(() => ({}))) as Json;
      if (res.status !== 200)
        throw apiError("server", str(v.message) || "The upload failed.");
      const url = str(v.url);
      if (!url) throw apiError("server", "The upload gave no address.");
      return url;
    },
  };
}
