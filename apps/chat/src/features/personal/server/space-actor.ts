import type { Actor } from "~/platform/actor";
import type { auth } from "~/platform/auth";
import { PERSONAL_SPACE } from "@soroi/suite/personal-space";
import { isAdminRole } from "~/features/members/roles";
import { personalActor } from "~/features/personal/server/actor";
import { openWorkspace } from "~/features/spaces/server/app-access";

type Api = Pick<typeof auth, "session"> & {
  workspaces: Pick<(typeof auth)["workspaces"], "current" | "list">;
};

/** The person in the space a file or channel belongs to, or null when this sign-in does not open that space. */
export async function spaceActor(
  api: Api,
  spaceId: string,
): Promise<Actor | null> {
  const signedIn = await api.session();
  if (!signedIn) return null;
  if (spaceId === PERSONAL_SPACE) return personalActor(signedIn);
  const current = await openWorkspace(api, spaceId);
  if (!current) return null;
  return {
    userId: signedIn.user.id,
    workspaceId: spaceId,
    isAdmin: isAdminRole(current.role),
  };
}
