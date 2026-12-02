import type { OverlayActor } from "~/features/overlay/server/service";
import type { SyncCell } from "~/features/translations/translations";
import { and, asc, eq, inArray, isNotNull, isNull } from "drizzle-orm";
import { z } from "zod/v4";
import { branchOrNull } from "~/features/branches/branches";
import { applyBranchChanges } from "~/features/branches/server/apply-branch-changes";
import { branch } from "~/features/branches/server/schema";
import { loadBranchOverlay } from "~/features/branches/server/service";
import {
  guidesForOrigin,
  recordSeen,
} from "~/features/locations/server/service";
import {
  leavePresence,
  roomOf,
  updatePresence,
} from "~/features/overlay/server/presence";
import { authenticateOverlay } from "~/features/overlay/server/service";
import { getProjectById } from "~/features/projects/server/service";
import { applyChanges } from "~/features/translations/server/apply-changes";
import { failureMessage } from "~/features/translations/server/failure-message";
import {
  revision,
  translation,
  translationKey,
} from "~/features/translations/server/schema";
import {
  findStaleLocales,
  keySchema,
  localeCodeSchema,
} from "~/features/translations/translations";
import { db } from "~/platform/db";

// The browser sends the preflight without the token, so it gets an answer for any origin.
// The real request then passes only from the origin its grant was made for.
function corsHeaders(origin: string | null): Record<string, string> {
  if (!origin) return {};
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Authorization, Content-Type",
    "Access-Control-Max-Age": "600",
    Vary: "Origin",
  };
}

function json(request: Request, body: unknown, status = 200) {
  return Response.json(body, {
    status,
    headers: corsHeaders(request.headers.get("origin")),
  });
}

export function handleOverlayPreflight(request: Request) {
  return new Response(null, {
    status: 204,
    headers: corsHeaders(request.headers.get("origin")),
  });
}

async function withGrant(
  request: Request,
  run: (grant: OverlayActor) => Promise<Response>,
) {
  const grant = await authenticateOverlay(db, request);
  if (!grant) {
    return json(
      request,
      { error: "Sign in to Soroi Translate again from this page." },
      401,
    );
  }
  return run(grant);
}

export function handleOverlayTexts(request: Request) {
  return withGrant(request, async (grant) => {
    const found = await getProjectById(db, grant.projectId);
    if (!found) return json(request, { error: "Project not found." }, 404);
    const rows = await db
      .select({
        key: translationKey.key,
        description: translationKey.description,
        locale: translation.locale,
        value: translation.value,
        syncedAt: translation.syncedAt,
        contentChangedAt: translation.contentChangedAt,
      })
      .from(translationKey)
      .leftJoin(translation, eq(translation.keyId, translationKey.id))
      .where(eq(translationKey.projectId, found.id))
      .orderBy(asc(translationKey.key));
    const keys = new Map<
      string,
      {
        key: string;
        description: string;
        values: Record<string, string>;
        // Branch name → locale → the branch's text.
        branches: Record<string, Record<string, string>>;
        earlier: Record<string, string[]>;
        stale: Record<string, string[]>;
      }
    >();
    const sync = new Map<string, Record<string, SyncCell>>();
    for (const row of rows) {
      const entry = keys.get(row.key) ?? {
        key: row.key,
        description: row.description,
        values: {},
        branches: {},
        earlier: {},
        stale: {},
      };
      keys.set(row.key, entry);
      if (!row.locale) continue;
      const cells = sync.get(row.key) ?? {};
      cells[row.locale] = row;
      sync.set(row.key, cells);
      if (row.value !== null) entry.values[row.locale] = row.value;
    }
    // A dev site may run any open branch (`translate pull --branch`), so branch texts match too.
    const open = await db
      .select({ name: branch.name })
      .from(branch)
      .where(and(eq(branch.projectId, found.id), isNull(branch.mergedAt)))
      .orderBy(asc(branch.name));
    for (const { name } of open) {
      const overlay = await loadBranchOverlay(db, found.id, name);
      if (!overlay) continue;
      for (const [key, description] of overlay.keys) {
        if (!keys.has(key))
          keys.set(key, {
            key,
            description,
            values: {},
            branches: {},
            earlier: {},
            stale: {},
          });
      }
      for (const [id, text] of overlay.texts) {
        const [key = "", locale = ""] = id.split("\u0000");
        const entry = keys.get(key);
        if (!entry || text.value === null) continue;
        (entry.branches[name] ??= {})[locale] = text.value;
      }
    }
    for (const [key, cells] of sync) {
      const entry = keys.get(key);
      if (entry) entry.stale = findStaleLocales(cells);
    }
    // A dev or staging site often runs texts from before the last pull, so earlier texts must match too.
    const earlier = await db
      .selectDistinct({
        key: revision.keyName,
        locale: revision.locale,
        text: revision.before,
      })
      .from(revision)
      .where(
        and(
          eq(revision.projectId, found.id),
          inArray(revision.kind, ["value", "draft_published"]),
          isNotNull(revision.before),
        ),
      );
    for (const row of earlier) {
      const entry = keys.get(row.key);
      if (!entry || !row.locale || !row.text) continue;
      if (row.text === entry.values[row.locale]) continue;
      (entry.earlier[row.locale] ??= []).push(row.text);
    }
    return json(request, {
      project: {
        slug: found.slug,
        name: found.name,
        sourceLocale: found.sourceLocale,
      },
      locales: found.locales,
      branches: open.map((row) => row.name),
      user: { name: grant.userName },
      keys: [...keys.values()],
      guides: await guidesForOrigin(db, found.id, grant.origin),
    });
  });
}

const saveSchema = z.object({
  message: z.string().max(500).optional(),
  branch: z.string().max(60).optional(),
  edits: z
    .array(
      z.object({
        key: keySchema,
        locale: localeCodeSchema,
        value: z.string().max(20_000),
      }),
    )
    .min(1)
    .max(50),
});

export function handleOverlaySave(request: Request) {
  return withGrant(request, async (grant) => {
    const parsed = saveSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success)
      return json(request, { error: "Invalid request." }, 400);
    const change = {
      projectId: grant.projectId,
      actor: { userId: grant.userId, source: "overlay" as const },
      message: parsed.data.message,
      edits: parsed.data.edits.map((edit) => ({
        type: "set" as const,
        ...edit,
      })),
    };
    const target = branchOrNull(parsed.data.branch);
    const result = target
      ? await applyBranchChanges(db, { ...change, branch: target })
      : await applyChanges(db, change);
    if (!result.ok)
      return json(request, { error: failureMessage(result) }, 400);
    return json(request, { changeNumber: result.changeSet?.number ?? null });
  });
}

const seenSchema = z.object({
  url: z.string().max(2000),
  title: z.string().max(500).default(""),
  keys: z.array(keySchema).max(500),
});

// The editor reports the keys it found on a page, so every key can link to the pages that show it.
export function handleOverlaySeen(request: Request) {
  return withGrant(request, async (grant) => {
    const parsed = seenSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success)
      return json(request, { error: "Invalid request." }, 400);
    const result = await recordSeen(db, {
      projectId: grant.projectId,
      origin: grant.origin,
      url: parsed.data.url,
      title: parsed.data.title,
      keys: parsed.data.keys,
      userId: grant.userId,
    });
    return json(request, result);
  });
}

const presenceSchema = z.object({
  // A random id per tab, so one person in two tabs shows twice.
  session: z.string().min(8).max(64),
  path: z.string().max(2000),
  x: z.number().min(0).max(1).nullable(),
  y: z.number().min(0).max(1_000_000).nullable(),
  editing: z.boolean().default(false),
  leaving: z.boolean().default(false),
});

// The editor calls this a few times a second. It answers with the other cursors on the same page.
export function handleOverlayPresence(request: Request) {
  return withGrant(request, async (grant) => {
    const parsed = presenceSchema.safeParse(
      await request.json().catch(() => null),
    );
    if (!parsed.success)
      return json(request, { error: "Invalid request." }, 400);
    const { session, path, x, y, editing, leaving } = parsed.data;
    const room = roomOf(grant.projectId, grant.origin, path);
    if (leaving) {
      leavePresence(room, session);
      return json(request, { others: [] });
    }
    const others = updatePresence(room, {
      session,
      userId: grant.userId,
      name: grant.userName ?? "Someone",
      x,
      y,
      editing,
    });
    return json(request, { others });
  });
}
