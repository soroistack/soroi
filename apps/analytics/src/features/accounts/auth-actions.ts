import { markAppOpened } from "@soroi/suite";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod/v4";
import { auth, identityPool } from "~/features/accounts/server/auth";

// Clears the shared cookie, so this signs the user out of every Soroi app.
export const logOut = createServerFn({ method: "POST" }).handler(async () => {
  await auth.signOut();
  return { ok: true };
});

export const finishIntro = createServerFn({ method: "POST" }).handler(
  async () => {
    const user = await auth.user();
    if (user) await markAppOpened(identityPool, user.id, "analytics");
  },
);

// Sets the active workspace of the shared session, so every Soroi app follows.
// The auth package accepts this change only over POST.
export const switchWorkspace = createServerFn({ method: "POST" })
  .validator(z.object({ workspaceId: z.string() }))
  .handler(({ data }) => auth.workspaces.switch(data));

// The switcher opens the home page afterwards: pages of the old workspace may not exist in the new one.
export function openWorkspace(workspaceId: string) {
  return switchWorkspace({ data: { workspaceId } });
}
