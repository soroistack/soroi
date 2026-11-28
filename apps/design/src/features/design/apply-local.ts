import type { DesignDocument, DesignNode, Op } from "~/features/design/design";
import { descendantIds } from "~/features/design/tree";

// Applies ops to a document in memory. The editor uses it for instant edits, and MCP uses it
// to check a write before it reaches the database. It skips ops that do not fit; applyOps
// on the server is the one that rejects them.
export function applyOpsLocally(
  doc: DesignDocument,
  ops: Op[],
): DesignDocument {
  let { pages, nodes, tokens } = doc;
  for (const op of ops) {
    switch (op.op) {
      case "create":
        if (!nodes.some((node) => node.id === op.node.id))
          nodes = [...nodes, op.node as DesignNode];
        break;
      case "update":
        nodes = nodes.map((node) =>
          node.id === op.id ? ({ ...node, ...op.patch } as DesignNode) : node,
        );
        break;
      case "delete": {
        const gone = descendantIds(nodes, op.id);
        gone.add(op.id);
        nodes = nodes.filter((node) => !gone.has(node.id));
        break;
      }
      case "setToken":
        tokens = [
          ...tokens.filter(
            (token) =>
              !(token.kind === op.token.kind && token.name === op.token.name),
          ),
          op.token,
        ];
        break;
      case "deleteToken":
        tokens = tokens.filter(
          (token) => !(token.kind === op.kind && token.name === op.name),
        );
        break;
      case "createPage":
        pages = [
          ...pages,
          { id: op.id, name: op.name, position: pages.length },
        ];
        break;
      case "renamePage":
        pages = pages.map((page) =>
          page.id === op.id ? { ...page, name: op.name } : page,
        );
        break;
      case "deletePage":
        pages = pages.filter((page) => page.id !== op.id);
        nodes = nodes.filter((node) => node.pageId !== op.id);
        break;
    }
  }
  return { ...doc, pages, nodes, tokens };
}

// The ops that undo `ops` on `doc`. Built before the ops run, so it sees the old values.
export function inverseOps(doc: DesignDocument, ops: Op[]): Op[] {
  const groups: Op[][] = [];
  let current = doc;
  for (const op of ops) {
    const inverse: Op[] = [];
    groups.push(inverse);
    const byId = new Map(current.nodes.map((node) => [node.id, node]));
    switch (op.op) {
      case "create":
        inverse.push({ op: "delete", id: op.node.id });
        break;
      case "update": {
        const before = byId.get(op.id);
        if (!before) break;
        const patch: Record<string, unknown> = {};
        for (const key of Object.keys(op.patch))
          patch[key] = before[key as keyof DesignNode];
        inverse.push({ op: "update", id: op.id, patch });
        break;
      }
      case "delete": {
        const gone = descendantIds(current.nodes, op.id);
        const removed = current.nodes.filter(
          (node) => node.id === op.id || gone.has(node.id),
        );
        // Parents first, so each create finds its parent.
        const ordered = sortParentsFirst(removed);
        for (const node of ordered) inverse.push({ op: "create", node });
        break;
      }
      case "setToken": {
        const before = current.tokens.find(
          (token) =>
            token.kind === op.token.kind && token.name === op.token.name,
        );
        inverse.push(
          before
            ? ({ op: "setToken", token: before } as Op)
            : { op: "deleteToken", kind: op.token.kind, name: op.token.name },
        );
        break;
      }
      case "deleteToken": {
        const before = current.tokens.find(
          (token) => token.kind === op.kind && token.name === op.name,
        );
        if (before) inverse.push({ op: "setToken", token: before } as Op);
        break;
      }
      case "createPage":
        inverse.push({ op: "deletePage", id: op.id });
        break;
      case "renamePage": {
        const before = current.pages.find((page) => page.id === op.id);
        if (before)
          inverse.push({ op: "renamePage", id: op.id, name: before.name });
        break;
      }
      case "deletePage": {
        const before = current.pages.find((page) => page.id === op.id);
        if (!before) break;
        inverse.push({ op: "createPage", id: before.id, name: before.name });
        const removed = current.nodes.filter((node) => node.pageId === op.id);
        for (const node of sortParentsFirst(removed))
          inverse.push({ op: "create", node });
        break;
      }
    }
    current = applyOpsLocally(current, [op]);
  }
  // Later ops undo first. Inside one group the order stays, so parents come before children.
  return groups.reverse().flat();
}

function sortParentsFirst(nodes: DesignNode[]) {
  const ids = new Set(nodes.map((node) => node.id));
  const result: DesignNode[] = [];
  const placed = new Set<string>();
  let remaining = nodes;
  while (remaining.length > 0) {
    const ready = remaining.filter(
      (node) =>
        !node.parentId || !ids.has(node.parentId) || placed.has(node.parentId),
    );
    if (ready.length === 0) break;
    for (const node of ready) {
      result.push(node);
      placed.add(node.id);
    }
    remaining = remaining.filter((node) => !placed.has(node.id));
  }
  return result;
}
