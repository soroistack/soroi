import type { TokenActor } from "~/features/api-tokens/server/service";
import type {
  BranchSummary,
  ExportResponse,
  MergeConflict,
} from "~/features/sync/sync-format";
import { z } from "zod/v4";
import { authenticateToken } from "~/features/api-tokens/server/service";
import { branchNameSchema, branchOrNull } from "~/features/branches/branches";
import {
  createBranch,
  listBranches,
  loadBranchOverlay,
  mergeBranch,
} from "~/features/branches/server/service";
import { getProjectById } from "~/features/projects/server/service";
import { upsertTexts } from "~/features/sync/server/upsert-texts";
import {
  exportTexts,
  listChangeSets,
} from "~/features/translations/server/queries";
import {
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
    const branch = branchOrNull(url.searchParams.get("branch"));
    const found = await getProjectById(db, token.projectId);
    if (!found) return errorResponse(404, "Project not found.");
    const overlay = branch
      ? await loadBranchOverlay(db, found.id, branch)
      : null;
    if (branch && !overlay)
      return errorResponse(
        404,
        `Branch "${branch}" does not exist. Create it with translate branch ${branch}.`,
      );
    const texts = await exportTexts(db, found.id, overlay);
    const body: ExportResponse = {
      project: {
        slug: found.slug,
        name: found.name,
        sourceLocale: found.sourceLocale,
      },
      locales: found.locales.map((locale) => locale.code),
      branch,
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
  branch: z.string().max(60).optional(),
  keys: z
    .array(
      z.object({
        key: keySchema,
        description: z.string().max(2000).optional(),
        values: textMap.optional(),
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
      branch: branchOrNull(body.data.branch),
    });
    if (!result.ok) return errorResponse(400, result.message);
    return Response.json(result.response);
  });
}

export function handleBranches(request: Request) {
  return withToken(request, "read", async (token) => {
    const rows = await listBranches(db, token.projectId);
    const branches: BranchSummary[] = rows.map((row) => ({
      name: row.name,
      createdAt: row.createdAt.toISOString(),
      mergedAt: row.mergedAt?.toISOString() ?? null,
      mergeChangeNumber: row.mergeChangeNumber,
      texts: row.texts,
      newKeys: row.newKeys,
      conflicts: row.conflicts,
    }));
    return Response.json({ branches });
  });
}

export function handleCreateBranch(request: Request) {
  return withToken(request, "write", async (token) => {
    const body = z
      .object({ name: branchNameSchema })
      .safeParse(await request.json().catch(() => null));
    if (!body.success) return errorResponse(400, z.prettifyError(body.error));
    const result = await createBranch(db, {
      projectId: token.projectId,
      name: body.data.name,
      userId: token.userId,
    });
    if (!result.ok)
      return errorResponse(409, `Branch "${body.data.name}" already exists.`);
    return Response.json({ name: result.branch.name });
  });
}

const mergeBodySchema = z.object({
  branch: z.string().max(60),
  message: z.string().max(500).optional(),
  // With "branch" or "main", conflicts take that side. Without it, a conflict stops the merge.
  conflicts: z.enum(["branch", "main"]).optional(),
});

export function handleMerge(request: Request) {
  return withToken(request, "write", async (token) => {
    const body = mergeBodySchema.safeParse(
      await request.json().catch(() => null),
    );
    if (!body.success) return errorResponse(400, z.prettifyError(body.error));
    const side = body.data.conflicts;
    let choices: Record<string, "branch" | "main"> | undefined;
    if (side) {
      const overlay = await loadBranchOverlay(
        db,
        token.projectId,
        body.data.branch,
      );
      choices = Object.fromEntries(
        [...(overlay?.texts.keys() ?? [])].map((id) => [id, side]),
      );
    }
    const result = await mergeBranch(db, {
      projectId: token.projectId,
      branch: body.data.branch,
      actor: actorOf(token),
      message: body.data.message,
      choices,
    });
    if (!result.ok) {
      const conflicts: MergeConflict[] = (result.conflicts ?? []).map(
        (item) => ({
          key: item.key,
          locale: item.locale,
          branch: item.branch,
          main: item.main,
        }),
      );
      return Response.json(
        { error: result.message, conflicts },
        { status: 409 },
      );
    }
    return Response.json(result);
  });
}

export function handleChanges(request: Request) {
  return withToken(request, "read", async (token) => {
    const branch = new URL(request.url).searchParams.get("branch");
    const changes = await listChangeSets(db, token.projectId, {
      limit: 30,
      branch: branch === null ? undefined : branchOrNull(branch),
    });
    return Response.json({ changes });
  });
}
