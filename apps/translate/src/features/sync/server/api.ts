import type { TokenActor } from "~/features/api-tokens/server/service";
import type { ExportResponse } from "~/features/sync/sync-format";
import { z } from "zod/v4";
import { authenticateToken } from "~/features/api-tokens/server/service";
import { getProjectById } from "~/features/projects/server/service";
import { upsertTexts } from "~/features/sync/server/upsert-texts";
import { publishDrafts } from "~/features/translations/server/publish-drafts";
import {
  exportTexts,
  listChangeSets,
} from "~/features/translations/server/queries";
import {
  draftGroupSchema,
  keySchema,
  localeCodeSchema,
} from "~/features/translations/translations";
import { db } from "~/platform/db";

function errorResponse(status: number, message: string) {
  return Response.json({ error: message }, { status });
}

async function withToken(
  request: Request,
  access: "read" | "write",
  run: (token: TokenActor) => Promise<Response>,
) {
  const token = await authenticateToken(db, request.headers);
  if (!token) {
    return errorResponse(
      401,
      "Missing or unknown token. Create one in the project settings.",
    );
  }
  if (access === "write" && !token.canWrite) {
    return errorResponse(
      403,
      "This token can only read. Create a token with write access.",
    );
  }
  return run(token);
}

function actorOf(token: TokenActor, source: "cli" | "mcp" = "cli") {
  return { userId: token.userId, source, tokenName: token.name };
}

export function handleExport(request: Request) {
  return withToken(request, "read", async (token) => {
    const url = new URL(request.url);
    const drafts = url.searchParams.get("drafts") === "1";
    const group = url.searchParams.get("group") ?? undefined;
    const found = await getProjectById(db, token.projectId);
    if (!found) return errorResponse(404, "Project not found.");
    const texts = await exportTexts(db, found.id, { drafts, group });
    const body: ExportResponse = {
      project: {
        slug: found.slug,
        name: found.name,
        sourceLocale: found.sourceLocale,
      },
      locales: found.locales.map((locale) => locale.code),
      drafts,
      keys: texts.keys,
      latestChange: texts.latestChange
        ? {
            number: texts.latestChange.number,
            createdAt: texts.latestChange.createdAt.toISOString(),
          }
        : null,
    };
    return Response.json(body);
  });
}

const textMap = z.record(localeCodeSchema, z.string().max(20_000));

export const upsertBodySchema = z.object({
  message: z.string(),
  overwrite: z.boolean().default(false),
  keys: z
    .array(
      z.object({
        key: keySchema,
        description: z.string().max(2000).optional(),
        values: textMap.optional(),
        drafts: textMap.optional(),
      }),
    )
    .max(5000),
});

export function handleUpsert(request: Request) {
  return withToken(request, "write", async (token) => {
    const body = upsertBodySchema.safeParse(
      await request.json().catch(() => null),
    );
    if (!body.success) return errorResponse(400, z.prettifyError(body.error));
    const result = await upsertTexts(db, {
      projectId: token.projectId,
      actor: actorOf(token),
      message: body.data.message,
      keys: body.data.keys,
      overwrite: body.data.overwrite,
    });
    if (!result.ok) return errorResponse(400, result.message);
    return Response.json(result.response);
  });
}

const publishBodySchema = z.object({
  group: draftGroupSchema.nullable().default(null),
  message: z.string().max(500).optional(),
});

export function handlePublishDrafts(request: Request) {
  return withToken(request, "write", async (token) => {
    const body = publishBodySchema.safeParse(
      await request.json().catch(() => ({})),
    );
    if (!body.success) return errorResponse(400, z.prettifyError(body.error));
    const result = await publishDrafts(db, {
      projectId: token.projectId,
      actor: actorOf(token),
      group: body.data.group,
      message: body.data.message,
    });
    return Response.json({
      published: result.published,
      changeNumber: result.changeSet?.number ?? null,
    });
  });
}

export function handleChanges(request: Request) {
  return withToken(request, "read", async (token) => {
    const changes = await listChangeSets(db, token.projectId, { limit: 30 });
    return Response.json({ changes });
  });
}
