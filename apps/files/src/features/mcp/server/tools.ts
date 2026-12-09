import type { Member, NodeRow } from "~/features/nodes/server/service";
import type { DbOrTx } from "~/platform/db";
import { TRPCError } from "@trpc/server";
import { and, eq, isNull } from "drizzle-orm";
import { z } from "zod/v4";
import { linkedFiles } from "~/features/linked/server/linked";
import { workspaceMembers } from "~/features/members/server/members";
import { formatBytes, isTextLike } from "~/features/nodes/file-types";
import { isUuid, requireAccess } from "~/features/nodes/server/access";
import { node } from "~/features/nodes/server/schema";
import {
  ensurePath,
  getNode,
  listMyFiles,
  listSharedWithMe,
  openFolder,
  searchNodes,
} from "~/features/nodes/server/service";
import { setLink, setPerson } from "~/features/shares/server/service";
import { blobStore } from "~/features/storage/server/blob-store";
import { addFile, replaceFile } from "~/features/uploads/server/upload";

export interface ToolContext {
  db: DbOrTx;
  actor: Member & { canWrite: boolean };
  baseUrl: string;
}

export interface ToolOutput {
  text: string;
  data?: unknown;
  isError?: boolean;
}

// Method syntax keeps the input parameter bivariant, so typed tools fit in one list.
export interface McpTool<TInput = unknown> {
  name: string;
  title: string;
  description: string;
  write: boolean;
  input: z.ZodType<TInput>;
  run(ctx: ToolContext, input: TInput): Promise<ToolOutput>;
}

function defineTool<TInput>(tool: McpTool<TInput>) {
  return tool as McpTool;
}

const READ_LIMIT = 200 * 1024;
const UPLOAD_LIMIT = 10 * 1024 * 1024;

function notFound(message: string): never {
  throw new TRPCError({ code: "NOT_FOUND", message });
}

const nodeUrl = (ctx: ToolContext, row: { id: string; kind: string }) =>
  `${ctx.baseUrl}/${row.kind === "folder" ? "folder" : "file"}/${row.id}`;

const listed = (ctx: ToolContext, row: NodeRow) => ({
  id: row.id,
  kind: row.kind,
  name: row.name,
  ...(row.kind === "file"
    ? { type: row.mime, size: formatBytes(row.size) }
    : {}),
  owner: row.ownerName,
  updatedAt: row.updatedAt.toISOString(),
  url: nodeUrl(ctx, row),
});

/**
 * A folder by id, or by a path from the top of the person's files ("Clients/Acme"). Empty or "/"
 * is the top, which is null.
 */
async function folderRef(ctx: ToolContext, ref: string | undefined) {
  const value = (ref ?? "").trim();
  if (!value || value === "/") return null;
  if (isUuid(value)) return value;
  let parentId: string | null = null;
  for (const segment of value.split("/").filter(Boolean)) {
    const [found]: { id: string }[] = await ctx.db
      .select({ id: node.id })
      .from(node)
      .where(
        and(
          eq(node.workspaceId, ctx.actor.workspaceId),
          eq(node.ownerId, ctx.actor.userId),
          parentId === null
            ? isNull(node.parentId)
            : eq(node.parentId, parentId),
          eq(node.kind, "folder"),
          eq(node.name, segment.trim()),
          isNull(node.trashedAt),
        ),
      )
      .limit(1);
    if (!found) notFound(`There is no folder "${value}" in your files.`);
    parentId = found.id;
  }
  return parentId;
}

async function fileRef(ctx: ToolContext, ref: string) {
  if (!isUuid(ref.trim()))
    notFound("Pass a file id from list_files or search_files.");
  return ref.trim();
}

const listFiles = defineTool({
  name: "list_files",
  title: "List files",
  description:
    "Lists a folder of the person's files: folders first, then files, with ids and links. Without a folder it lists the top of My files, what others shared with the person, and the workspace's Docs documents and Sheets spreadsheets (they open in their own app). A folder is an id or a path like Clients/Acme.",
  write: false,
  input: z.object({
    folder: z
      .string()
      .max(1000)
      .optional()
      .describe("Folder id or path from the top. Leave out for the top."),
  }),
  async run(ctx, input) {
    const folderId = await folderRef(ctx, input.folder);
    if (folderId) {
      const opened = await openFolder(ctx.db, ctx.actor, folderId);
      return {
        text: `${opened.folder.name}: ${opened.items.length} items. You can ${opened.role === "view" ? "only view" : "change"} it.`,
        data: {
          folder: { id: opened.folder.id, name: opened.folder.name },
          path: opened.crumbs.map((crumb) => crumb.name).join("/"),
          items: opened.items.map((row) => listed(ctx, row)),
        },
      };
    }
    const [mine, shared, linked] = await Promise.all([
      listMyFiles(ctx.db, ctx.actor),
      listSharedWithMe(ctx.db, ctx.actor),
      linkedFiles(ctx.db, ctx.actor.workspaceId),
    ]);
    return {
      text: `My files: ${mine.length} items. Shared with me: ${shared.length}. Docs and Sheets: ${linked.length}.`,
      data: {
        myFiles: mine.map((row) => listed(ctx, row)),
        sharedWithMe: shared.map((row) => listed(ctx, row)),
        docsAndSheets: linked.slice(0, 50).map((row) => ({
          app: row.app,
          id: row.id,
          title: row.title,
          updatedAt: row.updatedAt.toISOString(),
          url: row.url,
        })),
      },
    };
  },
});

const searchFiles = defineTool({
  name: "search_files",
  title: "Search files",
  description:
    "Finds files and folders by name among the person's own files and what others shared with them, plus Docs documents and Sheets spreadsheets by title.",
  write: false,
  input: z.object({ query: z.string().min(1).max(200) }),
  async run(ctx, input) {
    const [items, linked] = await Promise.all([
      searchNodes(ctx.db, ctx.actor, input.query, 50),
      linkedFiles(ctx.db, ctx.actor.workspaceId, input.query.trim()),
    ]);
    return {
      text: `${items.length} files and folders, ${linked.length} documents and spreadsheets.`,
      data: {
        files: items.map((row) => ({ ...listed(ctx, row), folder: row.path })),
        docsAndSheets: linked.slice(0, 30).map((row) => ({
          app: row.app,
          id: row.id,
          title: row.title,
          url: row.url,
        })),
      },
    };
  },
});

const readFile = defineTool({
  name: "read_file",
  title: "Read a file",
  description: `Returns a file's details, and its text for text files (txt, md, csv, json, code; up to ${READ_LIMIT / 1024} KB). Other files (images, PDFs, Office files) come with a link for the person. Docs and Sheets files are read with the docs and sheets tools.`,
  write: false,
  input: z.object({ file: z.string().describe("The file id.") }),
  async run(ctx, input) {
    const id = await fileRef(ctx, input.file);
    const { item } = await getNode(ctx.db, ctx.actor, id);
    if (item.kind !== "file")
      return { isError: true, text: "This is a folder. Use list_files." };
    const details = listed(ctx, item);
    if (!isTextLike(item.mime))
      return {
        text: `${item.name} is ${item.mime}, ${formatBytes(item.size)}. Its content is not text; give the person the link.`,
        data: details,
      };
    const [row] = await ctx.db
      .select({ blobKey: node.blobKey })
      .from(node)
      .where(eq(node.id, id));
    const end = Math.min(item.size, READ_LIMIT) - 1;
    const text =
      end < 0
        ? ""
        : await new Response(
            await blobStore().get(row!.blobKey!, { start: 0, end }),
          ).text();
    const cut = item.size > READ_LIMIT;
    return {
      text: `${item.name}${cut ? ` (first ${READ_LIMIT / 1024} KB of ${formatBytes(item.size)})` : ""}:\n\n${text}`,
      data: details,
    };
  },
});

const uploadFile = defineTool({
  name: "upload_file",
  title: "Upload a file",
  description: `Saves a file in the person's files: text as is, or other files as base64. Up to ${UPLOAD_LIMIT / 1024 / 1024} MB. Missing folders of the path are made. With replace, it saves a new version of an existing file instead.`,
  write: true,
  input: z.object({
    name: z
      .string()
      .min(1)
      .max(255)
      .describe("File name with extension, like notes.md."),
    folder: z
      .string()
      .max(1000)
      .optional()
      .describe(
        "Folder id, or a path like Clients/Acme. Leave out for the top of My files.",
      ),
    text: z.string().optional().describe("The content as text."),
    base64: z
      .string()
      .optional()
      .describe("The content as base64, for binary files."),
    type: z
      .string()
      .max(200)
      .optional()
      .describe(
        "Content type, like text/csv. Guessed from the name when left out.",
      ),
    replace: z
      .string()
      .optional()
      .describe("Id of a file to replace with this content."),
  }),
  async run(ctx, input) {
    if ((input.text === undefined) === (input.base64 === undefined))
      return { isError: true, text: "Pass either text or base64." };
    const bytes =
      input.text !== undefined
        ? Buffer.from(input.text, "utf8")
        : Buffer.from(input.base64!, "base64");
    if (bytes.length > UPLOAD_LIMIT)
      return {
        isError: true,
        text: `The file is bigger than ${UPLOAD_LIMIT / 1024 / 1024} MB. Ask the person to upload it in Soroi Files.`,
      };
    const body = new Response(bytes).body!;
    const declaredType = input.type ?? "";
    if (input.replace) {
      const id = await fileRef(ctx, input.replace);
      await replaceFile(ctx.db, ctx.actor, {
        id,
        declaredType,
        size: bytes.length,
        body,
      });
      return {
        text: `Saved a new version of the file.`,
        data: { id, url: `${ctx.baseUrl}/file/${id}` },
      };
    }
    let parentId: string | null = null;
    const ref = (input.folder ?? "").trim();
    if (ref && isUuid(ref)) parentId = ref;
    else if (ref && ref !== "/")
      parentId = (
        await ensurePath(ctx.db, ctx.actor, {
          parentId: null,
          path: ref.split("/").filter(Boolean),
        })
      ).folderId;
    const created = await addFile(ctx.db, ctx.actor, {
      parentId,
      name: input.name,
      declaredType,
      size: bytes.length,
      body,
    });
    return {
      text: `Uploaded ${created.name} (${formatBytes(created.size)}).`,
      data: { id: created.id, url: `${ctx.baseUrl}/file/${created.id}` },
    };
  },
});

const createFolderTool = defineTool({
  name: "create_folder",
  title: "Create a folder",
  description:
    "Makes a folder path in the person's files, like Clients/Acme/2027. Folders that exist are kept.",
  write: true,
  input: z.object({
    path: z.string().min(1).max(1000),
    parent: z
      .string()
      .optional()
      .describe("Parent folder id. Leave out for the top of My files."),
  }),
  async run(ctx, input) {
    const parentId = input.parent ? await folderRef(ctx, input.parent) : null;
    const { folderId } = await ensurePath(ctx.db, ctx.actor, {
      parentId,
      path: input.path.split("/").filter(Boolean),
    });
    return {
      text: `The folder is ready.`,
      data: { id: folderId, url: `${ctx.baseUrl}/folder/${folderId}` },
    };
  },
});

const shareFile = defineTool({
  name: "share_file",
  title: "Share a file or folder",
  description:
    "Shares one of the person's own files or folders. link: view (anyone with the link sees and downloads), edit (they can also add files to a folder), or off (the link stops working for good). person: an e-mail or name of someone in the workspace, with role view, edit or off. Returns the link to send.",
  write: true,
  input: z.object({
    id: z.string().describe("File or folder id."),
    link: z.enum(["view", "edit", "off"]).optional(),
    person: z.string().max(320).optional(),
    role: z
      .enum(["view", "edit", "off"])
      .optional()
      .describe("The person's access. Default view."),
  }),
  async run(ctx, input) {
    const id = await fileRef(ctx, input.id);
    if (!input.link && !input.person)
      return { isError: true, text: "Pass link, person, or both." };
    await requireAccess(ctx.db, ctx.actor, id, "owner");
    const done: string[] = [];
    let url: string | null = null;
    if (input.link) {
      const result = await setLink(ctx.db, ctx.actor, {
        nodeId: id,
        role: input.link === "off" ? null : input.link,
      });
      url = result.token ? `${ctx.baseUrl}/s/${result.token}` : null;
      done.push(url ? `Link (${input.link}): ${url}` : "The link is off.");
    }
    if (input.person) {
      const wanted = input.person.trim().toLowerCase();
      const members = await workspaceMembers(ctx.db, ctx.actor.workspaceId);
      const person =
        members.find((row) => row.email.toLowerCase() === wanted) ??
        members.find((row) => row.name.toLowerCase() === wanted);
      if (!person)
        return {
          isError: true,
          text: `No one in this workspace is "${input.person}". People: ${members.map((row) => row.email).join(", ")}.`,
        };
      const role = input.role ?? "view";
      await setPerson(ctx.db, ctx.actor, {
        nodeId: id,
        userId: person.id,
        role: role === "off" ? null : role,
      });
      done.push(
        role === "off"
          ? `${person.name} no longer has access.`
          : `${person.name} can ${role} it in Shared with me.`,
      );
    }
    return { text: done.join(" "), data: { id, link: url } };
  },
});

export const tools: McpTool[] = [
  listFiles,
  searchFiles,
  readFile,
  uploadFile,
  createFolderTool,
  shareFile,
];
