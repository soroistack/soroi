import type { HostCommand } from "~/features/apps/host-protocol";
import type { SecretBox } from "~/features/databases/server/agent-commands";
import {
  HOST_COMMAND_SECRET_PATHS,
  hostCommandSchema,
} from "~/features/apps/host-protocol";

type DeployApp = Extract<HostCommand, { type: "deployApp" }>;
type GitSource = Extract<DeployApp["source"], { kind: "git" }>;

// A deployApp for git has no clone token while queued. Dokkr mints it when the agent claims the command.
export type QueuedHostCommand =
  | Exclude<HostCommand, { type: "deployApp" }>
  | (Omit<DeployApp, "source"> & {
      source:
        | Exclude<DeployApp["source"], GitSource>
        | Omit<GitSource, "cloneToken">;
    });

// Top-level keys that start with "encrypted" are wiped when the agent reports the result.
function secretKey(path: string) {
  return `encrypted:${path}`;
}

function readPath(value: Record<string, unknown>, path: string[]) {
  let current: unknown = value;
  for (const part of path) {
    if (typeof current !== "object" || current === null) return undefined;
    current = (current as Record<string, unknown>)[part];
  }
  return current;
}

function parentOf(value: Record<string, unknown>, path: string[]) {
  const parent = readPath(value, path.slice(0, -1));
  return typeof parent === "object" && parent !== null
    ? (parent as Record<string, unknown>)
    : null;
}

// Stores the command with HOST_COMMAND_SECRET_PATHS encrypted. The payload never holds a plaintext secret.
export function sealHostCommand(command: QueuedHostCommand, box: SecretBox) {
  const payload = structuredClone(command) as unknown as Record<
    string,
    unknown
  >;
  for (const path of HOST_COMMAND_SECRET_PATHS) {
    const parts = path.split(".");
    const parent = parentOf(payload, parts);
    const last = parts.at(-1);
    if (!parent || last === undefined || parent[last] === undefined) continue;
    payload[secretKey(path)] = box.encrypt(JSON.stringify(parent[last]));
    delete parent[last];
  }
  return payload;
}

// Decrypts the secret paths, adds a minted clone token to git deploys and checks the result.
export function openHostCommand(
  stored: Record<string, unknown>,
  box: SecretBox,
  cloneToken: string | null,
): HostCommand {
  const payload = structuredClone(stored);
  for (const path of HOST_COMMAND_SECRET_PATHS) {
    const sealed = payload[secretKey(path)];
    delete payload[secretKey(path)];
    if (typeof sealed !== "string") continue;
    const parts = path.split(".");
    const parent = parentOf(payload, parts);
    const last = parts.at(-1);
    if (!parent || last === undefined) continue;
    parent[last] = JSON.parse(box.decrypt(sealed)) as unknown;
  }
  const source = payload.source;
  if (
    payload.type === "deployApp" &&
    typeof source === "object" &&
    source !== null &&
    (source as { kind?: unknown }).kind === "git" &&
    cloneToken !== null
  ) {
    (source as Record<string, unknown>).cloneToken = cloneToken;
  }
  return hostCommandSchema.parse(payload);
}

export function needsCloneToken(stored: Record<string, unknown>) {
  const source = stored.source;
  return (
    stored.type === "deployApp" &&
    typeof source === "object" &&
    source !== null &&
    (source as { kind?: unknown }).kind === "git"
  );
}

export function deploymentIdOf(stored: Record<string, unknown>) {
  return typeof stored.deploymentId === "string" ? stored.deploymentId : null;
}
