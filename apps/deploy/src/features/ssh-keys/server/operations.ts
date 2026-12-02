import type { CloudDeps } from "~/features/cloud-resources/server/service";
import type { DbOrTx } from "~/platform/db";
import { TRPCError } from "@trpc/server";
import {
  defaultCloudDeps,
  getResource,
  getResourceProvider,
  listResources,
  markGone,
  recordResource,
  requireWorkspaceCloud,
} from "~/features/cloud-resources/server/service";
import {
  defineOperation,
  FREE,
} from "~/features/operations/server/define-operation";
import {
  createSshKeyInput,
  deleteSshKeyInput,
  parseOpenSshPublicKey,
} from "~/features/ssh-keys/ssh-keys";
import { hasHetznerCode } from "~/providers/hetzner/errors";

function describeKey(publicKey: string) {
  const parsed = parseOpenSshPublicKey(publicKey);
  if (!parsed.ok) return "unknown type";
  const { algorithm, bits, comment } = parsed.key;
  const size = bits ? ` ${bits}-bit` : "";
  return comment
    ? `${algorithm}${size}, comment "${comment}"`
    : `${algorithm}${size}`;
}

// Refuses a name or key that the workspace already has. Hetzner checks the whole project later.
async function assertNewKey(
  db: DbOrTx,
  workspaceId: string,
  input: { name: string; publicKey: string },
) {
  const keys = await listResources(db, workspaceId, "ssh_key");
  if (keys.some((key) => key.name === input.name)) {
    throw new TRPCError({
      code: "CONFLICT",
      message: `An SSH key named "${input.name}" already exists. Choose another name.`,
    });
  }
  const identity = (value: string) => value.split(/\s+/).slice(0, 2).join(" ");
  const duplicate = keys.find(
    (key) => identity(key.data.publicKey) === identity(input.publicKey),
  );
  if (duplicate) {
    throw new TRPCError({
      code: "CONFLICT",
      message: `You already added this key as "${duplicate.name}".`,
    });
  }
}

const NOT_FOUND = () =>
  new TRPCError({ code: "NOT_FOUND", message: "SSH key not found." });

// Tests pass deps with a fake Hetzner. The registry uses the default.
export function createSshKeyOperations(deps: CloudDeps = defaultCloudDeps) {
  const create = defineOperation({
    name: "ssh_key.create",
    description:
      "Adds an SSH public key (ed25519, RSA or ECDSA) to the workspace, so new servers can include it. Free.",
    input: createSshKeyInput,
    plan: async ({ db, workspace }, input) => {
      await assertNewKey(db, workspace.id, input);
      const line = `Add SSH key "${input.name}" (${describeKey(input.publicKey)})`;
      return {
        summary: `Add SSH key "${input.name}"`,
        effects: [line],
        destructive: false,
        paid: false,
        cost: FREE,
        subject: { type: "ssh_key", id: null, label: input.name },
      };
    },
    execute: async ({ db, workspace }, input) => {
      await assertNewKey(db, workspace.id, input);
      const cloud = await requireWorkspaceCloud(db, workspace, deps);
      let key;
      try {
        key = await cloud.provider.createSshKey({
          name: cloud.toHetznerName(input.name),
          publicKey: input.publicKey,
          labels: cloud.labels,
        });
      } catch (error) {
        // Hetzner allows each public key once per project, and projects hold many workspaces.
        if (hasHetznerCode(error, "uniqueness_error")) {
          throw new TRPCError({
            code: "CONFLICT",
            message:
              "Soroi Deploy cannot add this key. Each public key can be added once. Generate a new key for this workspace.",
          });
        }
        throw error;
      }
      const row = await recordResource(db, {
        workspaceId: workspace.id,
        projectId: cloud.projectId,
        kind: "ssh_key",
        data: key,
        name: input.name,
      });
      return { id: row.id, name: row.name, fingerprint: key.fingerprint };
    },
  });

  const remove = defineOperation({
    name: "ssh_key.delete",
    description:
      "Removes an SSH key from the workspace. Servers that already have the key keep it.",
    input: deleteSshKeyInput,
    plan: async ({ db, workspace }, input) => {
      const key = await getResource(db, workspace.id, "ssh_key", input.id);
      if (!key) throw NOT_FOUND();
      return {
        summary: `Delete SSH key "${key.name}"`,
        effects: [
          `Delete SSH key "${key.name}" (${describeKey(key.data.publicKey)}, fingerprint ${key.data.fingerprint})`,
          "Servers that already have this key keep it. New servers cannot use it.",
        ],
        destructive: true,
        paid: false,
        cost: FREE,
        subject: { type: "ssh_key", id: key.id, label: key.name },
      };
    },
    execute: async ({ db, workspace }, input) => {
      const key = await getResource(db, workspace.id, "ssh_key", input.id);
      if (!key) throw NOT_FOUND();
      const provider = await getResourceProvider(db, key, deps);
      try {
        await provider.deleteSshKey(Number(key.hetznerId));
      } catch (error) {
        if (!hasHetznerCode(error, "not_found")) throw error;
      }
      await markGone(db, key.id);
      return { id: key.id, name: key.name };
    },
  });

  return { create, remove };
}

export const sshKeyOperations = createSshKeyOperations();
