import type { Owner } from "~/features/documents/server/service";
import { suiteOrigins } from "@soroi/suite/urls";
import { TRPCError } from "@trpc/server";
import { and, eq } from "drizzle-orm";
import {
  asiceBytes,
  asiceName,
  reportName,
  reportPdf,
} from "~/features/documents/server/outputs";
import { document, signer } from "~/features/documents/server/schema";
import {
  createDocument,
  documentSigners,
  documentUrl,
  isUuid,
  maxFileBytes,
  ownDocument,
} from "~/features/documents/server/service";
import { readBlob } from "~/features/storage/server/blob-store";
import { auth, desktopAuth } from "~/platform/auth";
import { db } from "~/platform/db";
import { env } from "~/platform/env";

// Plain HTTP routes: uploads, the import from other Soroi apps and the downloads.

const STATUS: Partial<Record<TRPCError["code"], number>> = {
  BAD_REQUEST: 400,
  UNAUTHORIZED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  PAYLOAD_TOO_LARGE: 413,
};

function errorResponse(error: unknown, headers = new Headers()) {
  if (error instanceof TRPCError && STATUS[error.code])
    return Response.json(
      { message: error.message },
      { status: STATUS[error.code], headers },
    );
  console.error("Sign request failed", error);
  return Response.json(
    { message: "Something went wrong. Try again." },
    { status: 500, headers },
  );
}

/** The signed-in owner of a plain request. Renewed session cookies go into `headers`. */
async function requestOwner(
  request: Request,
  headers: Headers,
): Promise<Owner | null> {
  const api = auth.withRequest(request);
  const user = await api.user();
  for (const cookie of api.headers.getSetCookie())
    headers.append("set-cookie", cookie);
  if (!user) return null;
  const current = await api.workspaces.current();
  if (!current) return null;
  return {
    userId: user.id,
    workspaceId: current.workspace.id,
    name: user.name ?? "",
    email: user.email,
  };
}

/**
 * The owner behind a desktop app's `Authorization: Bearer fi_…` token. "missing-scope": a token
 * made before Files added "sign". The person connects the app again.
 */
async function tokenOwner(
  request: Request,
): Promise<Owner | "missing-scope" | null> {
  // Only the token goes to the auth check. Cookies of the request stay out.
  const api = desktopAuth.withRequest(
    new Request(request.url, {
      headers: {
        authorization: request.headers.get("authorization") ?? "",
        "user-agent": request.headers.get("user-agent") ?? "",
      },
    }),
  );
  const current = await api.session();
  if (!current) return null;
  if (!current.scopes?.includes("sign")) return "missing-scope";
  const workspace = await api.workspaces.current().catch(() => null);
  if (!workspace) return null;
  return {
    userId: current.user.id,
    workspaceId: workspace.workspace.id,
    name: current.user.name ?? "",
    email: current.user.email,
  };
}

const unauthorized = (headers: Headers) =>
  Response.json({ message: "Sign in first." }, { status: 401, headers });

async function readBody(request: Request) {
  const size = Number(request.headers.get("content-length"));
  if (Number.isSafeInteger(size) && size > maxFileBytes() + 64 * 1024)
    throw new TRPCError({
      code: "PAYLOAD_TOO_LARGE",
      message: `A file can be up to ${env.SIGN_MAX_FILE_MB} MB.`,
    });
  return new Uint8Array(await request.arrayBuffer());
}

/** PUT /api/upload?name=<file name>. The body is the raw file. */
export async function handleUpload(request: Request) {
  const headers = new Headers();
  try {
    const owner = await requestOwner(request, headers);
    if (!owner) return unauthorized(headers);
    const params = new URL(request.url).searchParams;
    const doc = await createDocument(db, owner, {
      fileName: params.get("name") ?? "document",
      mime: request.headers.get("content-type") ?? "",
      bytes: await readBody(request),
    });
    return Response.json({ id: doc.id }, { headers });
  } catch (error) {
    return errorResponse(error, headers);
  }
}

function corsHeaders(request: Request) {
  const headers = new Headers();
  const origin = request.headers.get("origin");
  if (origin && suiteOrigins(env.SOROI_DOMAIN).includes(origin)) {
    headers.set("access-control-allow-origin", origin);
    headers.set("access-control-allow-credentials", "true");
    headers.set("access-control-allow-methods", "POST, OPTIONS");
    headers.set("vary", "origin");
  }
  return headers;
}

export const importPreflight = (request: Request) =>
  new Response(null, { status: 204, headers: corsHeaders(request) });

/**
 * POST /api/import from another Soroi app ("Send to Sign"): a form with `file`, and optional
 * `title` and `source`. A browser sends the shared session cookie, Burrow its `fi_` token.
 * Answers with the page to open.
 */
export async function handleImport(request: Request) {
  const headers = corsHeaders(request);
  // Only Soroi apps may send files here. A form on another site gets nothing in.
  const origin = request.headers.get("origin");
  if (origin && !suiteOrigins(env.SOROI_DOMAIN).includes(origin))
    return Response.json({ message: "Not allowed." }, { status: 403 });
  try {
    const owner = request.headers.has("authorization")
      ? await tokenOwner(request)
      : await requestOwner(request, headers);
    if (owner === "missing-scope")
      return Response.json(
        {
          message:
            "This app may not send files to Sign yet. Disconnect Soroi in its settings and connect again.",
        },
        { status: 403, headers },
      );
    if (!owner) return unauthorized(headers);
    await readBody(request.clone());
    const form = await request.formData();
    const file = form.get("file");
    if (!(file instanceof File))
      return Response.json(
        { message: "The form has no file." },
        { status: 400, headers },
      );
    const source = String(form.get("source") ?? "").slice(0, 40) || null;
    const doc = await createDocument(db, owner, {
      title: String(form.get("title") ?? "").slice(0, 200),
      fileName: file.name || "document",
      mime: file.type,
      bytes: new Uint8Array(await file.arrayBuffer()),
      source,
    });
    return Response.json({ id: doc.id, url: documentUrl(doc.id) }, { headers });
  } catch (error) {
    return errorResponse(error, headers);
  }
}

/** The document for a download: the owner's session, or a signer's `?t=<token>`. */
async function downloadable(request: Request, id: string, headers: Headers) {
  if (!isUuid(id)) return null;
  const token = new URL(request.url).searchParams.get("t");
  if (token) {
    const [row] = await db
      .select({ document })
      .from(signer)
      .innerJoin(document, eq(document.id, signer.documentId))
      .where(and(eq(signer.token, token), eq(document.id, id)));
    return row?.document ?? null;
  }
  const owner = await requestOwner(request, headers);
  if (!owner) return null;
  return ownDocument(db, owner, id).catch(() => null);
}

// Only types the browser shows safely open inline. The rest downloads.
const INLINE = /^(application\/pdf|image\/(png|jpeg|gif|webp)|text\/plain)$/;

function attachmentName(name: string, inline: boolean) {
  const ascii = name.replace(/[^\x20-\x7e]/g, "_").replace(/"/g, "'");
  return `${inline ? "inline" : "attachment"}; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(name)}`;
}

export async function handleDownload(
  request: Request,
  id: string,
  kind: "file" | "asice" | "report",
) {
  const headers = new Headers();
  try {
    const doc = await downloadable(request, id, headers);
    if (!doc)
      return Response.json(
        { message: "This document does not exist." },
        { status: 404, headers },
      );
    headers.set("cache-control", "private, no-store");
    if (kind === "file") {
      const download = new URL(request.url).searchParams.has("download");
      const inline = !download && INLINE.test(doc.mime);
      headers.set(
        "content-type",
        inline ? doc.mime : "application/octet-stream",
      );
      headers.set("content-disposition", attachmentName(doc.fileName, inline));
      if (doc.mime !== "application/pdf")
        headers.set(
          "content-security-policy",
          "sandbox; frame-ancestors 'self'",
        );
      return new Response(await readBlob(doc.blobKey), { headers });
    }
    const signers = await documentSigners(db, doc.id);
    if (kind === "asice") {
      const bytes = await asiceBytes(doc, signers);
      if (!bytes)
        return Response.json(
          { message: "Nobody has signed with Smart-ID yet." },
          { status: 404, headers },
        );
      headers.set("content-type", "application/vnd.etsi.asic-e+zip");
      headers.set("content-disposition", attachmentName(asiceName(doc), false));
      return new Response(new Uint8Array(bytes), { headers });
    }
    headers.set("content-type", "application/pdf");
    headers.set("content-disposition", attachmentName(reportName(doc), false));
    return new Response(new Uint8Array(await reportPdf(doc, signers)), {
      headers,
    });
  } catch (error) {
    return errorResponse(error, headers);
  }
}
