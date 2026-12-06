import { newKey, unwrapKey, wrapKey } from "~/features/vault/server/crypto";
import { env } from "~/platform/env";

const masterKey = () => Buffer.from(env.VAULT_KEY, "base64");

export function createProjectKey(projectId: string) {
  const key = newKey();
  return { key, wrapped: wrapKey(masterKey(), key, projectId) };
}

export function projectKey(project: { id: string; wrappedKey: string | null }) {
  // End-to-end projects have no server key. Only clients can open their items.
  if (!project.wrappedKey) {
    throw new Error("This project is end-to-end encrypted.");
  }
  return unwrapKey(masterKey(), project.wrappedKey, project.id);
}
