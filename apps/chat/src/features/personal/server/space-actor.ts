import type { Actor } from "~/platform/actor";
import type { auth } from "~/platform/auth";
import { PERSONAL_SPACE } from "@soroi/suite/personal-space";
import { isAdminRole } from "~/features/members/roles";
import { personalActor } from "~/features/personal/server/actor";

type Api = Pick<typeof auth, "session"> & {
  workspaces: Pick<(typeof auth)["workspaces"], "current">;
};

/** The person in the space a file or channel belongs to, or null when it is neither personal nor in their current workspace. */
export async function spaceActor(
  api: Api,
  spaceId: string,
): Promise<Actor | null> {
  const signedIn = await api.session();
  if (spaceId === PERSONAL_SPACE) return personalActor(signedIn);
  const current = signedIn ? await api.workspaces.current() : null;
  if (!signedIn || current?.workspace.id !== spaceId) return null;
  return {
    userId: signedIn.user.id,
    workspaceId: spaceId,
    isAdmin: isAdminRole(current.role),
  };
}
