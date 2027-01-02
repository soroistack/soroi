import type { Actor } from "~/platform/actor";
import { PERSONAL_SPACE } from "@soroi/suite/personal-space";

type SignedIn = { user: { id: string }; session: { method: string } };

/**
 * The person in the personal space, or null. Only a browser session gets in: an API token works for
 * one workspace, so the phone and desktop apps cannot reach personal chats with it.
 */
export function personalActor(current: SignedIn | null): Actor | null {
  if (!current || current.session.method === "token") return null;
  return {
    userId: current.user.id,
    workspaceId: PERSONAL_SPACE,
    isAdmin: false,
  };
}
