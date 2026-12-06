import { open, seal } from "~/features/vault/server/crypto";
import { projectKey } from "~/features/vault/server/project-key";

type ProjectKeyRow = { id: string; wrappedKey: string | null };

export function sealFields(
  project: ProjectKeyRow,
  secretId: string,
  fields: Record<string, string>,
) {
  return seal(
    projectKey(project),
    JSON.stringify(fields),
    `secret:${secretId}`,
  );
}

export function openFields(
  project: ProjectKeyRow,
  secretId: string,
  sealed: string,
) {
  return JSON.parse(
    open(projectKey(project), sealed, `secret:${secretId}`),
  ) as Record<string, string>;
}
