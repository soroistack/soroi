// "Attach from Files": Notes, Issues and Chat copy a file of Soroi Files into a page, an issue or a message.
// Their servers call Files with the person's own session cookie and the workspace the copy goes to, so
// Files alone decides what the person may open. Import it only in server code.
import { readCookie, sessionCookieName } from "./browser-lock";
import { suiteRuntime } from "./runtime";
import { appUrl } from "./urls";

export type AttachedFile = {
  name: string;
  type: string;
  size: number;
  body: ReadableStream<Uint8Array>;
};

const LIST_TIMEOUT_MS = 10_000;
const FILE_TIMEOUT_MS = 120_000;

function fail(status: number, message: string) {
  return Response.json({ message }, { status });
}

async function callFiles(request: Request, path: string, query: URLSearchParams, timeout: number) {
  const url = appUrl("files", suiteRuntime.domain, `${path}?${query}`);
  const name = sessionCookieName(url);
  const session = readCookie(request.headers.get("cookie"), name);
  if (!session) return fail(401, "Sign in first.");
  try {
    return await fetch(url, {
      headers: { cookie: `${name}=${session}` },
      redirect: "error",
      signal: AbortSignal.timeout(timeout),
    });
  } catch (error) {
    console.error("Soroi Files did not answer", error);
    return fail(502, "Soroi Files does not answer. Try again.");
  }
}

/** Files' own answer for the picker: `?folder=` opens a folder, `?q=` searches, neither is the top. */
export async function listAttachable(request: Request, workspaceId: string) {
  const asked = new URL(request.url).searchParams;
  const query = new URLSearchParams({ workspace: workspaceId });
  for (const name of ["folder", "q"]) {
    const value = asked.get(name);
    if (value) query.set(name, value);
  }
  const answer = await callFiles(request, "/api/attach", query, LIST_TIMEOUT_MS);
  return new Response(answer.body, {
    status: answer.status,
    headers: { "content-type": "application/json", "cache-control": "no-store" },
  });
}

/** The file when the person may open it in this workspace, else the answer to send. Read or cancel its body. */
export async function openAttachable(
  request: Request,
  workspaceId: string,
  fileId: string,
): Promise<AttachedFile | Response> {
  const answer = await callFiles(
    request,
    `/api/attach/${encodeURIComponent(fileId)}`,
    new URLSearchParams({ workspace: workspaceId }),
    FILE_TIMEOUT_MS,
  );
  if (!answer.ok || !answer.body) {
    const { message } = (await answer.json().catch(() => ({}))) as { message?: string };
    return fail(answer.ok ? 502 : answer.status, message ?? "Soroi Files does not answer. Try again.");
  }
  return {
    name: decodeURIComponent(answer.headers.get("x-file-name") ?? "file"),
    type: answer.headers.get("x-file-type") ?? "",
    size: Number(answer.headers.get("content-length")),
    body: answer.body,
  };
}
