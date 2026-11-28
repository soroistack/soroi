import type { DesignDocument, Token } from "~/features/design/design";
import type { NodeInput } from "~/features/design/tree";
import { applyOpsLocally } from "~/features/design/apply-local";
import { inputToOps } from "~/features/design/tree";

export const FIXTURE_PAGE = "00000000-0000-4000-8000-000000000001";

// Builds an in-memory document from nested input, for tests.
export function documentFrom(inputs: NodeInput[], tokens: Token[] = []) {
  const empty: DesignDocument = {
    pages: [{ id: FIXTURE_PAGE, name: "Page 1", position: 0 }],
    nodes: [],
    tokens,
    version: 0,
  };
  const { ops, ids } = inputToOps(inputs, {
    pageId: FIXTURE_PAGE,
    parentId: null,
    startPosition: 0,
  });
  return { doc: applyOpsLocally(empty, ops), ids };
}
