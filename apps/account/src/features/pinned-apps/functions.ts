// Server functions for the sign-up question and the pinned apps on the Profile page.
import type { SuiteAppId } from "@soroi/suite";
import { suiteApps } from "@soroi/suite";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod/v4";
import { starterApps, uses } from "~/features/pinned-apps/uses";
import { auth } from "~/platform/auth";
import { pool } from "~/platform/db";
import { isSameOrigin } from "~/platform/same-origin";

const useId = z.enum(uses.map((use) => use.id));
const appId = z.custom<SuiteAppId>(
  (value) => value !== "account" && suiteApps.some((app) => app.id === value),
);

// An empty list means the person skipped the question. Then their pins stay as they are.
export const saveUses = createServerFn({ method: "POST" })
  .validator(z.object({ uses: z.array(useId) }))
  .handler(async ({ data }) => {
    if (!isSameOrigin())
      return { ok: false as const, error: "forbidden_origin" as const };
    const user = await auth.user();
    if (!user) return { ok: false as const, error: "not_signed_in" as const };
    await pool.query(
      `update auth.users set signup_uses = $2, pinned_apps = coalesce($3, pinned_apps), updated_at = now()
       where id = $1::uuid`,
      [
        user.id,
        data.uses,
        data.uses.length > 0 ? starterApps(data.uses) : null,
      ],
    );
    return { ok: true as const };
  });

// Changes one app at a time, so quick clicks on several apps do not overwrite each other.
export const setAppPinned = createServerFn({ method: "POST" })
  .validator(z.object({ app: appId, pinned: z.boolean() }))
  .handler(async ({ data }) => {
    if (!isSameOrigin())
      return { ok: false as const, error: "forbidden_origin" as const };
    const user = await auth.user();
    if (!user) return { ok: false as const, error: "not_signed_in" as const };
    const others = "array_remove(coalesce(pinned_apps, '{}'), $2::text)";
    await pool.query(
      `update auth.users set pinned_apps = ${data.pinned ? `array_append(${others}, $2::text)` : others}, updated_at = now()
       where id = $1::uuid`,
      [user.id, data.app],
    );
    return { ok: true as const };
  });
