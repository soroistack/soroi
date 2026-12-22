import type { AttachItem, AttachListing } from "@soroi/suite";
import type { Member, NodeRow } from "~/features/nodes/server/service";
import { TRPCError } from "@trpc/server";
import { eq } from "drizzle-orm";
import { formatBytes } from "~/features/nodes/file-types";
import { requireAccess } from "~/features/nodes/server/access";
import { node } from "~/features/nodes/server/schema";
import {
  listMyFiles,
  listSharedWithMe,
  openFolder,
  searchNodes,
} from "~/features/nodes/server/service";
import { blobStore } from "~/features/storage/server/blob-store";
import { errorResponse } from "~/features/uploads/server/request-actor";
import { auth } from "~/platform/auth";
import { db } from "~/platform/db";

// The servers of Notes, Issues and Chat call these two with the person's session cookie
// (`@soroi/suite/attach-files`). `?workspace=` is where the copy goes: the person must be in it, and
// only its files are reachable, whatever workspace the session has open.
async function memberOf(request: Request): Promise<Member> {
  const api = auth.withRequest(request);
  const user = await api.user();
  if (!user)
    throw new TRPCError({ code: "UNAUTHORIZED", message: "Sign in first." });
  const workspaceId = new URL(request.url).searchParams.get("workspace") ?? "";
  const workspaces = await api.workspaces.list();
  if (!workspaces.some((row) => row.workspace.id === workspaceId))
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "You are not in this workspace.",
    });
  return { kind: "member", userId: user.id, workspaceId };
}

const item = (row: NodeRow, note = ""): AttachItem => ({
  id: row.id,
  kind: row.kind,
  name: row.name,
  mime: row.mime,
  size: row.size,
  sizeLabel: row.kind === "file" ? formatBytes(row.size) : "",
  note,
});

async function listing(
  actor: Member,
  folderId: string | null,
  query: string,
): Promise<AttachListing> {
  if (query) {
    const found = await searchNodes(db, actor, query, 50);
    return {
      crumbs: [],
      groups: [{ title: null, items: found.map((row) => item(row, row.path)) }],
    };
  }
  if (folderId) {
    const opened = await openFolder(db, actor, folderId);
    return {
      crumbs: [
        ...opened.crumbs,
        { id: opened.folder.id, name: opened.folder.name },
      ],
      groups: [{ title: null, items: opened.items.map((row) => item(row)) }],
    };
  }
  const [mine, shared] = await Promise.all([
    listMyFiles(db, actor),
    listSharedWithMe(db, actor),
  ]);
  return {
    crumbs: [],
    groups: [
      { title: "My files", items: mine.map((row) => item(row)) },
      {
        title: "Shared with me",
        items: shared.map((row) => item(row, row.ownerName)),
      },
    ].filter((group) => group.items.length > 0),
  };
}

/** GET /api/attach: a folder, a search, or the top with the person's own and shared files. */
export async function listForAttach(request: Request) {
  try {
    const actor = await memberOf(request);
    const asked = new URL(request.url).searchParams;
    return Response.json(
      await listing(
        actor,
        asked.get("folder"),
        (asked.get("q") ?? "").trim().slice(0, 200),
      ),
    );
  } catch (error) {
    return errorResponse(error);
  }
}

/**
 * GET /api/attach/:id: the bytes for a copy. The real type goes in a header of its own, so a browser
 * that opens this URL only downloads the file.
 */
export async function openForAttach(request: Request, id: string) {
  try {
    const actor = await memberOf(request);
    await requireAccess(db, actor, id, "view");
    const [file] = await db
      .select({
        name: node.name,
        mime: node.mime,
        size: node.size,
        blobKey: node.blobKey,
      })
      .from(node)
      .where(eq(node.id, id));
    if (!file?.blobKey)
      throw new TRPCError({ code: "NOT_FOUND", message: "Pick a file." });
    return new Response(await blobStore().get(file.blobKey), {
      headers: {
        "content-type": "application/octet-stream",
        "content-disposition": "attachment",
        "content-length": String(file.size),
        "cache-control": "no-store",
        "x-content-type-options": "nosniff",
        "x-file-name": encodeURIComponent(file.name),
        "x-file-type": file.mime,
      },
    });
  } catch (error) {
    return errorResponse(error);
  }
}
