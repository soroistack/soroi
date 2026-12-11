import type { Owner } from "~/features/documents/server/service";
import type { DbOrTx } from "~/platform/db";
import { z } from "zod/v4";
import {
  addSigner,
  createDocument,
  documentUrl,
  getDocument,
  listDocuments,
} from "~/features/documents/server/service";

export interface ToolContext {
  db: DbOrTx;
  owner: Owner;
  canWrite: boolean;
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

const UPLOAD_LIMIT = 10 * 1024 * 1024;

export const tools: McpTool[] = [
  defineTool({
    name: "list_documents",
    title: "List documents",
    description:
      "Lists the person's documents for signing, newest first, with who has signed.",
    write: false,
    input: z.object({}),
    async run(ctx) {
      const rows = await listDocuments(ctx.db, ctx.owner);
      return {
        text: `${rows.length} documents.`,
        data: rows.map((row) => ({ ...row, url: documentUrl(row.id) })),
      };
    },
  }),
  defineTool({
    name: "get_document",
    title: "Get a document",
    description:
      "Returns one document with its signers: who signed, when, and how (Smart-ID or e-mail code).",
    write: false,
    input: z.object({ id: z.string() }),
    async run(ctx, input) {
      const doc = await getDocument(ctx.db, ctx.owner, input.id);
      return {
        text: `${doc.title}: ${doc.signers.filter((row) => row.signedAt).length} of ${doc.signers.length} signed.`,
        data: {
          ...doc,
          url: documentUrl(doc.id),
          // Signing links are secrets of each signer. The agent gets none.
          signers: doc.signers.map(({ url: _url, ...row }) => row),
        },
      };
    },
  }),
  defineTool({
    name: "create_document",
    title: "Add a document to sign",
    description:
      "Adds a file people will sign. Give `text` for a plain text file, or `base64` for any file (up to 10 MB). The file cannot change afterwards.",
    write: true,
    input: z.object({
      fileName: z.string().min(1).max(200),
      title: z.string().max(200).optional(),
      mime: z.string().max(100).optional(),
      text: z.string().optional(),
      base64: z.string().optional(),
    }),
    async run(ctx, input) {
      const bytes =
        input.base64 !== undefined
          ? Buffer.from(input.base64, "base64")
          : Buffer.from(input.text ?? "", "utf8");
      if (bytes.byteLength > UPLOAD_LIMIT)
        return { isError: true, text: "The file is over 10 MB." };
      const doc = await createDocument(ctx.db, ctx.owner, {
        title: input.title,
        fileName: input.fileName,
        mime:
          input.mime ??
          (input.base64 !== undefined
            ? "application/octet-stream"
            : "text/plain"),
        bytes,
        source: "mcp",
      });
      return {
        text: `Added ${doc.title}. Open ${documentUrl(doc.id)} to add signers.`,
        data: { id: doc.id, url: documentUrl(doc.id) },
      };
    },
  }),
  defineTool({
    name: "add_signer",
    title: "Ask someone to sign",
    description:
      "Adds a person who must sign the document. With invite true they get an e-mail with their signing link.",
    write: true,
    input: z.object({
      documentId: z.string(),
      name: z.string().max(200),
      email: z.string().max(320),
      invite: z.boolean().default(true),
    }),
    async run(ctx, input) {
      const result = await addSigner(ctx.db, ctx.owner, input);
      return {
        text: result.invited
          ? `Invited ${input.email}.`
          : `Added ${input.email}. No e-mail was sent.`,
      };
    },
  }),
];
