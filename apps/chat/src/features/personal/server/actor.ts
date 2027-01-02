import type { Access } from "~/features/spaces/server/app-access";
import type { Actor } from "~/platform/actor";
import { PERSONAL_SPACE } from "@soroi/suite/personal-space";
import { opensAllSpaces } from "~/features/spaces/server/app-access";

type SignedIn = Access & { user: { id: string } };

/**
 * The person in the personal space, or null. A browser gets in, and an app that signed in to
 * everything. The token of one workspace does not.
 */
export function personalActor(current: SignedIn | null): Actor | null {
  if (!current) return null;
  if (current.session.method === "token" && !opensAllSpaces(current))
    return null;
  return {
    userId: current.user.id,
    workspaceId: PERSONAL_SPACE,
    isAdmin: false,
  };
}
