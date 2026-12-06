import type { RelayPlan, RelayRequest } from "~/features/relay/relay-types";
import {
  applyAgentEdit,
  findItem,
  findItems,
  undoTarget,
} from "~/features/relay/relay-items";
import {
  loadHistory,
  sync,
  vaultSnapshot,
  writeForAgent,
} from "~/features/vault/vault-state";

const asIds = (value: unknown) =>
  Array.isArray(value) ? value.map(String) : [];

/** The plan for one request, or null when this phone lacks a vault the request names and another device should answer. */
export function planRelay(request: RelayRequest): RelayPlan | null {
  const { vaults, items } = vaultSnapshot();
  const open = new Set(vaults.filter((v) => !v.waiting).map((v) => v.id));
  const input = request.input;

  switch (request.tool) {
    case "find_items": {
      const wanted = asIds(input.vaultIds);
      if (wanted.length === 0 || !wanted.every((id) => open.has(id)))
        return null;
      return {
        needsApproval: false,
        summary: "",
        run: async () => findItems(vaults, items, input),
      };
    }
    case "save_item": {
      if (!open.has(String(input.vaultId))) return null;
      const { item } = findItem(
        vaults,
        items,
        String(input.vaultId),
        String(input.item),
      );
      return {
        needsApproval: false,
        summary: "",
        run: async () => {
          await writeForAgent(
            {
              vaultId: item.vaultId,
              itemId: item.id,
              data: applyAgentEdit(item.data, input),
              deleted: false,
            },
            request.requestId,
          );
          return { ok: true };
        },
      };
    }
    case "trash_item": {
      if (!open.has(String(input.vaultId))) return null;
      const { vault, item } = findItem(
        vaults,
        items,
        String(input.vaultId),
        String(input.item),
      );
      return {
        needsApproval: true,
        summary: `${request.agent} wants to move "${item.data.name}" in ${vault.name} to the trash.`,
        run: async () => {
          await writeForAgent(
            {
              vaultId: item.vaultId,
              itemId: item.id,
              data: item.data,
              deleted: true,
            },
            request.requestId,
          );
          return { ok: true };
        },
      };
    }
    case "undo_changes": {
      if (open.size === 0) return null;
      const hours = Math.min(168, Math.max(1, Number(input.hours) || 24));
      return {
        needsApproval: true,
        summary: `${request.agent} wants to undo its changes of the last ${hours} hours.`,
        run: () => undoChanges(request, hours),
      };
    }
    default:
      return null;
  }
}

// Each item this agent changed last goes back to the version before its first change in the window.
// Items it added go to the trash. Items someone changed after the agent stay.
async function undoChanges(request: RelayRequest, hours: number) {
  const since = Date.now() - hours * 3_600_000;
  // A pull brings the agent's own pushes with their real source.
  await sync();
  const { vaults, items } = vaultSnapshot();
  const editable = new Set(
    vaults.filter((v) => v.canEdit && !v.waiting).map((v) => v.id),
  );
  let restored = 0;
  for (const item of items) {
    if (!editable.has(item.vaultId) || item.source !== request.source) continue;
    const target = undoTarget(
      item,
      await loadHistory(item),
      request.source,
      since,
    );
    if (target === undefined || (target && !target.data)) continue;
    await writeForAgent(
      {
        vaultId: item.vaultId,
        itemId: item.id,
        data: target?.data ?? item.data,
        deleted: target ? target.deleted : true,
      },
      request.requestId,
    );
    restored++;
  }
  return { restored };
}
