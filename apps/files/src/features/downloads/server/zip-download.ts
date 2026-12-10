import type { ZipEntry } from "~/features/downloads/server/zip";
import type { Access, Actor } from "~/features/nodes/server/access";
import type { NodeKind } from "~/features/nodes/server/schema";
import type { DbOrTx } from "~/platform/db";
import { sql } from "drizzle-orm";
import { storedAsIs, zipStream } from "~/features/downloads/server/zip";
import { accessTo, idList, isUuid } from "~/features/nodes/server/access";
import { blobStore } from "~/features/storage/server/blob-store";
import { disposition } from "~/features/uploads/server/content";
import {
  errorResponse,
  requestActor,
} from "~/features/uploads/server/request-actor";
import { db } from "~/platform/db";

// A selection is one folder's items. This keeps a request from making thousands of access checks.
export const MAX_ZIP_ITEMS = 1000;

type TreeRow = {
  id: string;
  parent_id: string | null;
  kind: NodeKind;
  name: string;
  mime: string;
  size: string | number;
  blob_key: string | null;
  updated_at: Date | string;
};

/**
 * The picked nodes the actor can see, without those inside another picked folder. A share on a
 * folder covers everything in it, so access to a top node is access to its whole tree.
 */
async function visibleTops(db: DbOrTx, actor: Actor, ids: string[]) {
  const unique = [...new Set(ids)].filter(isUuid).slice(0, MAX_ZIP_ITEMS);
  const found: Access[] = [];
  for (const id of unique) {
    const access = await accessTo(db, actor, id);
    if (access) found.push(access);
  }
  const picked = new Set(found.map((access) => access.chain[0]!.id));
  return found.filter((access) =>
    access.chain.slice(1).every((row) => !picked.has(row.id)),
  );
}

// The picked nodes and everything under them, parents before children. Trashed nodes and all
// that is inside them stay out.
async function treeOf(db: DbOrTx, ids: string[]) {
  const result = await db.execute<TreeRow>(sql`
    with recursive tree as (
      select id, parent_id, kind, name, mime, size, blob_key, updated_at, array[lower(name) || '/' || id] as sort, 0 as depth
      from files.node where id in ${idList(ids)}
      union all
      select n.id, n.parent_id, n.kind, n.name, n.mime, n.size, n.blob_key, n.updated_at, tree.sort || (lower(n.name) || '/' || n.id), tree.depth + 1
      from files.node n join tree on n.parent_id = tree.id
      where tree.kind = 'folder' and n.trashed_at is null and tree.depth < 200
    )
    select id, parent_id, kind, name, mime, size, blob_key, updated_at from tree order by sort`);
  return result.rows;
}

// "name (2).txt" for the second item with a taken path. Names that differ only in case also
// clash, because Windows and macOS would overwrite one with the other.
function freePath(taken: Set<string>, folder: string, name: string) {
  const dot = name.lastIndexOf(".");
  const stem = dot > 0 ? name.slice(0, dot) : name;
  const extension = dot > 0 ? name.slice(dot) : "";
  for (let count = 1; ; count++) {
    const candidate = `${folder}${count === 1 ? name : `${stem} (${count})${extension}`}`;
    if (!taken.has(candidate.toLowerCase())) {
      taken.add(candidate.toLowerCase());
      return candidate;
    }
  }
}

function entriesOf(rows: TreeRow[]): ZipEntry[] {
  const pathOf = new Map<string, string>();
  const taken = new Set<string>();
  const entries: ZipEntry[] = [];
  for (const row of rows) {
    const parent = row.parent_id ? pathOf.get(row.parent_id) : undefined;
    const path = freePath(
      taken,
      parent === undefined ? "" : `${parent}/`,
      row.name,
    );
    pathOf.set(row.id, path);
    const date = new Date(row.updated_at);
    if (row.kind === "folder") {
      entries.push({ kind: "folder", path, date });
      continue;
    }
    const blobKey = row.blob_key;
    if (!blobKey) continue;
    entries.push({
      kind: "file",
      path,
      date,
      size: Number(row.size),
      store: storedAsIs(row.name, row.mime),
      open: () => blobStore().get(blobKey),
    });
  }
  return entries;
}

// One item: its own name. Several from one folder: that folder's name, when the actor sees it.
function zipName(tops: Access[]) {
  if (tops.length === 1) return tops[0]!.chain[0]!.name;
  const parent = tops[0]!.chain[1];
  const sameParent = tops.every(
    (access) => access.chain[1]?.id === parent?.id && access.rootIndex >= 1,
  );
  return parent && sameParent ? parent.name : "Files";
}

/** The zip of the picked nodes the actor can see, or null when the actor sees none of them. */
export async function zipOf(db: DbOrTx, actor: Actor, ids: string[]) {
  const tops = await visibleTops(db, actor, ids);
  if (tops.length === 0) return null;
  const rows = await treeOf(
    db,
    tops.map((access) => access.chain[0]!.id),
  );
  return { name: `${zipName(tops)}.zip`, entries: entriesOf(rows) };
}

/**
 * GET /api/zip?id=…&id=… or a POST form with `id` fields, for selections too long for a URL.
 * Link visitors add `?s=<token>`. Items the actor cannot see are left out.
 */
export async function serveZip(request: Request) {
  const headers = new Headers();
  try {
    if (request.method !== "GET" && request.method !== "POST")
      return new Response("Method not allowed", { status: 405, headers });
    const actor = await requestActor(request, headers);
    if (!actor) return new Response("Not found", { status: 404, headers });
    const ids =
      request.method === "POST"
        ? (await request.formData()).getAll("id").map(String)
        : new URL(request.url).searchParams.getAll("id");
    const zip = await zipOf(db, actor, ids);
    if (!zip) return new Response("Not found", { status: 404, headers });
    headers.set("content-type", "application/zip");
    headers.set("content-disposition", disposition("attachment", zip.name));
    headers.set("cache-control", "private, no-store");
    headers.set("x-content-type-options", "nosniff");
    return new Response(zipStream(zip.entries), { headers });
  } catch (error) {
    return errorResponse(error, headers);
  }
}
