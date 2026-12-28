import {
  markAppOpened,
  readFirstOpen,
  readPinnedApps,
  timeFormatOf,
  viewerColor,
} from "@soroi/suite";
// Server functions. Pages import them. In the browser, the TanStack Start compiler turns each body into an RPC call.
import { createServerFn } from "@tanstack/react-start";
import { getCookie } from "@tanstack/react-start/server";
import { TIME_ZONE_COOKIE } from "~/features/session/time-zone";
import { SIDE_AREA_COOKIE } from "~/features/shell/side-area";
import { isValidTimeZone } from "~/features/views/days";
import { auth } from "~/platform/auth";
import { pool } from "~/platform/db";

// The person's clock from Soroi Account. 24-hour when Account has not added the column yet.
async function timeFormatFor(userId: string) {
  try {
    const result = await pool.query<{ time_format: string | null }>(
      "select time_format from auth.users where id = $1::uuid",
      [userId],
    );
    return timeFormatOf(result.rows[0]?.time_format);
  } catch {
    return timeFormatOf(null);
  }
}

// The guard of every signed-in page. Null means signed out.
export const getSession = createServerFn().handler(async () => {
  const user = await auth.user();
  if (!user) return null;
  const [current, workspaces] = await Promise.all([
    auth.workspaces.current(),
    auth.workspaces.list(),
  ]);
  // UTC until the first page load has set the cookie.
  const zone = getCookie(TIME_ZONE_COOKIE);
  const [color, pinnedApps, firstOpen, timeFormat] = await Promise.all([
    viewerColor(auth.workspaces, current?.workspace.id, user.id),
    readPinnedApps(pool, user.id),
    readFirstOpen(pool, user.id, "calendar"),
    timeFormatFor(user.id),
  ]);
  return {
    user: {
      id: user.id,
      email: user.email,
      name: user.name,
      color,
      pinnedApps,
      firstOpen,
    },
    workspace: current?.workspace ?? null,
    // Notes tasks need one. They go to the own workspace, see personalWorkspace. Calendar itself ignores workspaces.
    workspaces: workspaces.map((row) => ({
      id: row.workspace.id,
      name: row.workspace.name,
    })),
    timeZone: zone && isValidTimeZone(zone) ? zone : "UTC",
    timeFormat,
    sideHidden: getCookie(SIDE_AREA_COOKIE) === "hidden",
  };
});

export type SessionData = NonNullable<Awaited<ReturnType<typeof getSession>>>;

// The browser asks for the session once per visit. The server render puts it in the query cache,
// so a click to another page waits for no request. A workspace switch reloads the page.
export const sessionQuery = {
  queryKey: ["session"],
  queryFn: () => getSession(),
  staleTime: Infinity,
  gcTime: Infinity,
};

export const signOut = createServerFn({ method: "POST" }).handler(() =>
  auth.signOut(),
);

export const finishIntro = createServerFn({ method: "POST" }).handler(
  async () => {
    const user = await auth.user();
    if (user) await markAppOpened(pool, user.id, "calendar");
  },
);
