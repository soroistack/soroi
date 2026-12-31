import type { ProjectRow } from "~/features/projects/server/service";
import type { Actor } from "~/platform/actor";
import { TRPCError } from "@trpc/server";
import { isAdminRole } from "~/features/members/roles";
import {
  createProject,
  findProject,
  listProjects,
  replaceDoc,
} from "~/features/projects/server/service";
import { UPLOAD_SCOPE } from "~/features/upload-api/scope";
import { auth } from "~/platform/auth";
import { db } from "~/platform/db";
import { env } from "~/platform/env";
import { readBody } from "~/platform/read-body";

const MAX_BYTES = 5_000_000;

const STATUS: Partial<Record<TRPCError["code"], number>> = {
  BAD_REQUEST: 422,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  CONFLICT: 409,
};

const json = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { "cache-control": "no-store" } });

// Only the desktop app's own token opens this API. A session cookie does not, so another site cannot
// use a signed-in browser.
async function actorOf(request: Request): Promise<Actor | null> {
  const scoped = auth.withRequest(request);
  const session = await scoped.session();
  if (
    session?.session.method !== "token" ||
    !session.scopes?.includes(UPLOAD_SCOPE)
  )
    return null;
  const current = await scoped.workspaces.current();
  if (!current) return null;
  return {
    userId: session.user.id,
    workspaceId: current.workspace.id,
    isAdmin: isAdminRole(current.role),
  };
}

const saved = (
  row: Pick<ProjectRow, "id" | "name" | "version" | "slug" | "published">,
) => ({
  id: row.id,
  name: row.name,
  version: row.version,
  url: `${env.BASE_URL}/p/${row.id}`,
  publicUrl: row.published ? `${env.BASE_URL}/${row.slug}` : null,
});

async function answer(
  request: Request,
  run: (actor: Actor) => Promise<Response>,
) {
  const actor = await actorOf(request);
  if (!actor) return json({ error: "Sign in to Soroi APIs." }, 401);
  try {
    return await run(actor);
  } catch (error) {
    const status = error instanceof TRPCError && STATUS[error.code];
    if (status) return json({ error: (error as TRPCError).message }, status);
    console.error("Upload API failed", error);
    return json({ error: "Something went wrong. Try again." }, 500);
  }
}

async function readDoc(request: Request): Promise<unknown> {
  const text = await readBody(request, MAX_BYTES);
  if (text === null)
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "The description is over 5 MB.",
    });
  try {
    return JSON.parse(text);
  } catch {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "The description is not JSON.",
    });
  }
}

// If-Match: "7" means: replace it only when nobody saved after version 7.
function baseVersion(request: Request) {
  const match = /^"?(\d{1,9})"?$/.exec(request.headers.get("if-match") ?? "");
  return match ? Number(match[1]) : null;
}

const validId = (id: string) => {
  if (!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id))
    throw new TRPCError({ code: "NOT_FOUND", message: "No such API project." });
  return id;
};

export const getProjects = (request: Request) =>
  answer(request, async (actor) =>
    json({ projects: (await listProjects(db, actor)).map(saved) }),
  );

export const postProject = (request: Request) =>
  answer(request, async (actor) =>
    json(
      saved(await createProject(db, actor, await readDoc(request), "app")),
      201,
    ),
  );

export const getProject = (request: Request, id: string) =>
  answer(request, async (actor) => {
    const row = await findProject(db, actor, validId(id));
    return json({ ...saved(row), api: row.doc });
  });

export const putProject = (request: Request, id: string) =>
  answer(request, async (actor) =>
    json(
      saved(
        await replaceDoc(db, actor, validId(id), await readDoc(request), {
          from: "app",
          baseVersion: baseVersion(request),
        }),
      ),
    ),
  );
