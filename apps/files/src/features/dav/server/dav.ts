import type { Item } from "~/features/dav/server/propfind";
import type { Entry, Parent, Target } from "~/features/dav/server/tree";
import type { Member } from "~/features/nodes/server/service";
import { TRPCError } from "@trpc/server";
import { hrefOf, multistatus } from "~/features/dav/server/propfind";
import {
  MY_FILES,
  SHARED,
  listParent,
  resolve,
} from "~/features/dav/server/tree";
import {
  createFolder,
  moveNodes,
  renameNode,
  trashNodes,
} from "~/features/nodes/server/service";
import {
  SizeMismatchError,
  blobStore,
} from "~/features/storage/server/blob-store";
import { disposition, parseRange } from "~/features/uploads/server/content";
import {
  NoRoomError,
  addFile,
  replaceFile,
  usage,
} from "~/features/uploads/server/upload";
import { auth } from "~/platform/auth";
import { db } from "~/platform/db";

// WebDAV class 1 at /dav/, for desktop apps that open Files like a network share (Burrow
// through GVfs). Login is HTTP Basic with a `fi_` API token as the password; the user name is
// ignored. Session cookies are never read here, so a web page cannot act through this route.

const ALLOW = "OPTIONS, GET, HEAD, PUT, DELETE, PROPFIND, MKCOL, MOVE";

const DAV_HEADERS = { dav: "1", allow: ALLOW, "ms-author-via": "DAV" };

class DavError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

function text(status: number, message: string, headers?: HeadersInit) {
  return new Response(message ? `${message}\n` : null, {
    status,
    headers: { "content-type": "text/plain; charset=utf-8", ...headers },
  });
}

/** The token from `Authorization: Basic …` (as the password) or `Bearer …`. */
export function tokenOf(header: string | null) {
  if (!header) return null;
  const basic = /^Basic\s+(\S+)$/i.exec(header)?.[1];
  if (basic) {
    const pair = Buffer.from(basic, "base64").toString("utf8");
    return pair.slice(pair.indexOf(":") + 1);
  }
  return /^Bearer\s+(\S+)$/i.exec(header)?.[1] ?? null;
}

async function davActor(request: Request): Promise<Member | null> {
  const token = tokenOf(request.headers.get("authorization"));
  if (!token?.startsWith("fi_")) return null;
  // Only the token goes to the auth check. Cookies of the request stay out.
  const api = auth.withRequest(
    new Request(request.url, {
      headers: {
        authorization: `Bearer ${token}`,
        "user-agent": request.headers.get("user-agent") ?? "",
      },
    }),
  );
  const user = await api.user();
  if (!user) return null;
  const current = await api.workspaces.current().catch(() => null);
  if (!current) return null;
  return { kind: "member", userId: user.id, workspaceId: current.workspace.id };
}

/** The path below /dav as names. Null when it is not under /dav or not valid UTF-8. */
export function segmentsOf(pathname: string) {
  if (pathname !== "/dav" && !pathname.startsWith("/dav/")) return null;
  try {
    return pathname
      .slice(4)
      .split("/")
      .filter(Boolean)
      .map((segment) => decodeURIComponent(segment));
  } catch {
    return null;
  }
}

function etagOf(entry: Entry) {
  return `"${entry.id}-${entry.updatedAt.getTime()}-${entry.size}"`;
}

function itemOf(entry: Entry, path: string[]): Item {
  const folder = entry.kind === "folder";
  return {
    href: hrefOf(path, folder),
    name: entry.davName,
    folder,
    size: entry.size,
    mime: entry.mime,
    etag: folder ? undefined : etagOf(entry),
    createdAt: entry.createdAt,
    updatedAt: entry.updatedAt,
  };
}

function folderItem(path: string[], name: string): Item {
  const now = new Date();
  return {
    href: hrefOf(path, true),
    name,
    folder: true,
    createdAt: now,
    updatedAt: now,
  };
}

async function quota(actor: Member) {
  const { usedBytes, quotaBytes } = await usage(db, actor.workspaceId);
  return { used: usedBytes, available: Math.max(0, quotaBytes - usedBytes) };
}

/** The folder a target lists, or null for a file. */
function listed(target: Target): Parent | null {
  if (target.kind === "top") return { area: target.area, id: null };
  if (target.kind === "node" && target.entry.kind === "folder")
    return { area: target.parent.area, id: target.entry.id };
  return null;
}

async function propfind(
  request: Request,
  actor: Member,
  path: string[],
  target: Target,
) {
  // Depth infinity is answered as depth 1. Clients walk the tree themselves.
  const depth = request.headers.get("depth") === "0" ? 0 : 1;
  const items: Item[] = [];
  if (target.kind === "root") {
    items.push({ ...folderItem([], "Soroi Files"), quota: await quota(actor) });
    if (depth === 1)
      items.push(
        folderItem([MY_FILES], MY_FILES),
        folderItem([SHARED], SHARED),
      );
  } else if (target.kind === "top") {
    items.push({
      ...folderItem(path, path[0]!),
      quota: await quota(actor),
    });
  } else if (target.kind === "node") {
    const item = itemOf(target.entry, path);
    if (item.folder) item.quota = await quota(actor);
    items.push(item);
  } else {
    return text(404, "Not found");
  }
  const parent = listed(target);
  if (depth === 1 && parent)
    for (const entry of await listParent(db, actor, parent))
      items.push(itemOf(entry, [...path, entry.davName]));
  return new Response(multistatus(items), {
    status: 207,
    headers: { "content-type": "application/xml; charset=utf-8" },
  });
}

async function get(request: Request, target: Target, head: boolean) {
  if (target.kind === "missing") return text(404, "Not found");
  if (target.kind !== "node" || target.entry.kind !== "file")
    return text(405, "This is a folder.", { allow: ALLOW });
  const file = target.entry;
  // Always a download: a browser that opens this URL never renders the file on this origin.
  const headers = new Headers({
    "content-type": "application/octet-stream",
    "content-disposition": disposition("attachment", file.name),
    "content-security-policy": "sandbox; default-src 'none'",
    "x-content-type-options": "nosniff",
    "accept-ranges": "bytes",
    "cache-control": "private, no-cache",
    etag: etagOf(file),
    "last-modified": file.updatedAt.toUTCString(),
  });
  if (!file.blobKey) return text(404, "Not found");
  const range = parseRange(request.headers.get("range"), file.size);
  if (range === "unsatisfiable") {
    headers.set("content-range", `bytes */${file.size}`);
    return new Response(null, { status: 416, headers });
  }
  const length = range ? range.end - range.start + 1 : file.size;
  headers.set("content-length", String(length));
  if (range)
    headers.set(
      "content-range",
      `bytes ${range.start}-${range.end}/${file.size}`,
    );
  const status = range ? 206 : 200;
  if (head) return new Response(null, { status, headers });
  const body = await blobStore().get(file.blobKey, range ?? undefined);
  return new Response(body, { status, headers });
}

/** A parent that takes new items. The top of "Shared with me" only lists shares. */
function writable(parent: Parent) {
  if (parent.area === "shared" && parent.id === null)
    throw new DavError(403, "Add files inside a shared folder.");
  return parent.id;
}

async function put(request: Request, actor: Member, target: Target | null) {
  if (!target) return text(409, "The folder does not exist.");
  if (target.kind === "root" || target.kind === "top")
    return text(405, "This is a folder.", { allow: ALLOW });
  if (target.kind === "node" && target.entry.kind === "folder")
    return text(405, "This is a folder.", { allow: ALLOW });
  // macOS Finder sends chunked uploads with the real length in its own header.
  const size = Number(
    request.headers.get("content-length") ??
      request.headers.get("x-expected-entity-length"),
  );
  if (!Number.isSafeInteger(size) || size < 0)
    return text(411, "The upload has no length.");
  const body = request.body ?? new Response("").body!;
  const declaredType = request.headers.get("content-type") ?? "";
  if (target.kind === "node") {
    await replaceFile(db, actor, {
      id: target.entry.id,
      declaredType,
      size,
      body,
    });
    return new Response(null, { status: 204 });
  }
  await addFile(db, actor, {
    parentId: writable(target.parent),
    name: target.name,
    declaredType,
    size,
    body,
  });
  return new Response(null, { status: 201 });
}

async function mkcol(request: Request, actor: Member, target: Target | null) {
  if (!target) return text(409, "The folder above does not exist.");
  if (target.kind !== "missing")
    return text(405, "It exists already.", { allow: ALLOW });
  if (request.body && request.headers.get("content-length") !== "0")
    return text(415, "MKCOL takes no body.");
  await createFolder(db, actor, {
    parentId: writable(target.parent),
    name: target.name,
  });
  return new Response(null, { status: 201 });
}

async function remove(actor: Member, target: Target | null) {
  if (!target || target.kind === "missing") return text(404, "Not found");
  if (target.kind !== "node")
    return text(403, "This folder cannot be deleted.");
  // Files keeps deleted items in its trash for 30 days, like the web app.
  await trashNodes(db, actor, { ids: [target.entry.id] });
  return new Response(null, { status: 204 });
}

function sameParent(a: Parent, b: Parent) {
  return a.area === b.area && a.id === b.id;
}

async function move(request: Request, actor: Member, target: Target | null) {
  if (!target || target.kind === "missing") return text(404, "Not found");
  if (target.kind !== "node") return text(403, "This folder cannot move.");
  const header = request.headers.get("destination");
  let destPath: string[] | null = null;
  try {
    destPath = header
      ? segmentsOf(new URL(header, request.url).pathname)
      : null;
  } catch {
    destPath = null;
  }
  if (!destPath) return text(400, "Give a Destination under /dav/.");
  const dest = await resolve(db, actor, destPath);
  if (!dest) return text(409, "The folder does not exist.");
  if (dest.kind === "root" || dest.kind === "top")
    return text(403, "This folder cannot be replaced.");
  if (dest.kind === "node" && dest.entry.id === target.entry.id)
    return text(403, "The source and the destination are the same.");
  const existed = dest.kind === "node";
  if (existed && request.headers.get("overwrite")?.toUpperCase() === "F")
    return text(412, "The destination exists.");
  const destParent = dest.parent;
  const destId = writable(destParent);
  const destName = dest.kind === "node" ? dest.entry.davName : dest.name;
  if (!sameParent(target.parent, destParent))
    await moveNodes(db, actor, { ids: [target.entry.id], parentId: destId });
  if (destName !== target.entry.davName)
    await renameNode(db, actor, { id: target.entry.id, name: destName });
  // The replaced item goes to the trash after the move worked, so a failed move loses nothing.
  if (dest.kind === "node")
    await trashNodes(db, actor, { ids: [dest.entry.id] });
  return new Response(null, { status: existed ? 204 : 201 });
}

const TRPC_STATUS: Partial<Record<TRPCError["code"], number>> = {
  BAD_REQUEST: 403,
  UNAUTHORIZED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  PAYLOAD_TOO_LARGE: 413,
};

function errorResponse(error: unknown) {
  if (error instanceof DavError) return text(error.status, error.message);
  if (error instanceof SizeMismatchError)
    return text(400, "The upload stopped before the end. Try again.");
  if (error instanceof TRPCError) {
    if (error.cause instanceof NoRoomError) return text(507, error.message);
    const status = TRPC_STATUS[error.code];
    if (status) return text(status, error.message);
  }
  console.error("Files WebDAV request failed", error);
  return text(500, "Something went wrong. Try again.");
}

export async function handleDav(request: Request) {
  try {
    const method = request.method.toUpperCase();
    if (method === "OPTIONS")
      return new Response(null, { status: 200, headers: DAV_HEADERS });
    const actor = await davActor(request);
    if (!actor)
      return text(401, "Sign in with a Soroi Files token.", {
        "www-authenticate": 'Basic realm="Soroi Files", charset="UTF-8"',
      });
    const path = segmentsOf(new URL(request.url).pathname);
    if (!path) return text(400, "Bad path.");
    const target = await resolve(db, actor, path);
    switch (method) {
      case "PROPFIND":
        return target
          ? await propfind(request, actor, path, target)
          : text(404, "Not found");
      case "GET":
      case "HEAD":
        return target
          ? await get(request, target, method === "HEAD")
          : text(404, "Not found");
      case "PUT":
        return await put(request, actor, target);
      case "MKCOL":
        return await mkcol(request, actor, target);
      case "DELETE":
        return await remove(actor, target);
      case "MOVE":
        return await move(request, actor, target);
      default:
        return text(501, `${method} is not supported.`, { allow: ALLOW });
    }
  } catch (error) {
    return errorResponse(error);
  }
}
