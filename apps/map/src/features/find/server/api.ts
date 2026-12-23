import { z } from "zod/v4";
import {
  acceptInvite,
  createInvite,
  forgetDevice,
  inviteInfo,
  look,
  registerDevice,
  removeShare,
  saveFixes,
  setPaused,
  sharesOf,
  stopShare,
} from "~/features/find/server/sharing";
import { auth } from "~/platform/auth";
import { env } from "~/platform/env";

// The JSON API of the Soroi Find phone app under /api/find/. The phone sends its Map API token
// (`mf_…`, scope "find") as `Authorization: Bearer`. A browser session is refused: its cookie also
// comes with requests from other soroi.dev pages.

const fixSchema = z.object({
  lng: z.number().min(-180).max(180),
  lat: z.number().min(-90).max(90),
  accuracy: z.number().min(0).max(100_000),
  time: z.number().int().positive(),
});

const bodies = {
  fixes: z.object({
    fixes: z.array(fixSchema).min(1).max(200),
    source: z.enum(["move", "ping", "open"]),
    battery: z.number().int().min(0).max(100).nullish(),
  }),
  device: z.object({
    pushToken: z.string().min(1).max(300).nullable(),
    platform: z.enum(["ios", "android"]),
  }),
  pause: z.object({ paused: z.boolean() }),
  accept: z.object({
    code: z.string().min(1).max(200),
    shareBack: z.boolean().default(false),
  }),
  person: z.object({ userId: z.string().uuid() }),
};

const json = (data: unknown, status = 200) =>
  Response.json(data, { status, headers: { "Cache-Control": "no-store" } });

async function caller() {
  const current = await auth.session();
  // Tokens of other tools (the CLI, scripts) do not reach locations.
  if (current?.session.method !== "token" || !current.scopes?.includes("find"))
    return null;
  return current.user;
}

async function read<T extends z.ZodType>(request: Request, schema: T) {
  const parsed = schema.safeParse(await request.json().catch(() => null));
  return parsed.success ? (parsed.data as z.infer<T>) : null;
}

export async function handleFind(request: Request): Promise<Response> {
  try {
    return await answer(request);
  } catch (error) {
    // Drizzle errors repeat the query values: positions, e-mails and push tokens. They must not
    // reach the server log or Soroi Errors.
    const { cause } = error as { cause?: { code?: string; message?: string } };
    throw new Error(
      `Find request failed: ${cause?.code ?? cause?.message ?? (error as Error).name}`,
    );
  }
}

async function answer(request: Request): Promise<Response> {
  const user = await caller();
  if (!user) return json({ error: "Sign in again." }, 401);
  const path = new URL(request.url).pathname.replace(/^\/api\/find\/?/, "");
  const route = `${request.method} ${path}`;
  const bad = json({ error: "Bad request." }, 400);

  if (route === "POST look") return json({ people: await look(user.id) });

  if (route === "POST fixes") {
    const body = await read(request, bodies.fixes);
    return body ? json(await saveFixes(user.id, body)) : bad;
  }
  if (route === "POST device") {
    const body = await read(request, bodies.device);
    if (!body) return bad;
    await registerDevice(user.id, body);
    return json({ ok: true });
  }
  if (route === "POST pause") {
    const body = await read(request, bodies.pause);
    if (!body) return bad;
    await setPaused(user.id, body.paused);
    return json({ ok: true });
  }
  if (route === "POST forget") {
    await forgetDevice(user.id);
    return json({ ok: true });
  }
  if (route === "GET shares") return json(await sharesOf(user.id));
  if (route === "POST shares/stop" || route === "POST shares/hide") {
    const body = await read(request, bodies.person);
    if (!body) return bad;
    if (path === "shares/stop") await stopShare(user.id, body.userId);
    else await removeShare(body.userId, user.id);
    return json(await sharesOf(user.id));
  }
  if (route === "POST invites") {
    const invite = await createInvite(user.id);
    if (!invite)
      return json(
        { error: "Too many open links. Wait for some to expire." },
        429,
      );
    return json({ ...invite, url: `${env.BASE_URL}/share/${invite.code}` });
  }
  if (route === "POST invites/accept") {
    const body = await read(request, bodies.accept);
    if (!body) return bad;
    const result = await acceptInvite(user.id, body.code, body.shareBack);
    if (!result.ok)
      return json(
        {
          error:
            result.error === "own"
              ? "This is your own link. Send it to someone else."
              : "This link is used up or expired. Ask for a new one.",
        },
        400,
      );
    return json(result);
  }
  const info = route.match(/^GET invites\/([\w-]+)$/);
  if (info) {
    const owner = await inviteInfo(info[1]!);
    return owner ? json({ owner }) : json({ error: "Not found." }, 404);
  }
  return json({ error: "Not found." }, 404);
}
