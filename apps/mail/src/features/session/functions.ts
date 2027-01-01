import {
  markAppOpened,
  readFirstOpen,
  readPinnedApps,
  viewerColor,
} from "@soroi/suite";
import { createServerFn } from "@tanstack/react-start";
import { getRequest, getRequestHeaders } from "@tanstack/react-start/server";
import { timeZoneFromCookie } from "~/features/clock/time-zone-cookie";
import { auth } from "~/platform/auth";
import { pool } from "~/platform/db";

function validTimeZone(zone: string | null) {
  if (!zone) return "UTC";
  try {
    new Intl.DateTimeFormat("en", { timeZone: zone });
    return zone;
  } catch {
    return "UTC";
  }
}

export const getSession = createServerFn().handler(async () => {
  const user = await auth.user();
  if (!user) {
    const elsewhere = await auth.withRequest(getRequest()).user();
    return elsewhere ? ("locked" as const) : null;
  }
  const current = await auth.workspaces.current();
  const [color, pinnedApps, firstOpen] = await Promise.all([
    viewerColor(auth.workspaces, current?.workspace.id, user.id),
    readPinnedApps(pool, user.id),
    readFirstOpen(pool, user.id, "mail"),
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
    timeZone: validTimeZone(
      timeZoneFromCookie(getRequestHeaders().get("cookie")),
    ),
  };
});

export type SessionData = Exclude<
  Awaited<ReturnType<typeof getSession>>,
  "locked" | null
>;

export const signOut = createServerFn({ method: "POST" }).handler(() =>
  auth.signOut(),
);

export const finishIntro = createServerFn({ method: "POST" }).handler(
  async () => {
    const user = await auth.user();
    if (user) await markAppOpened(pool, user.id, "mail");
  },
);
