import type {
  DesignDocument,
  DesignNode,
  Token,
} from "~/features/design/design";
import { childrenOf, descendantIds } from "~/features/design/tree";

export type ProjectPreview = {
  rootId: string;
  nodes: DesignNode[];
  tokens: Token[];
} | null;

// The first screen of the first page, with every component it uses, so a card can draw it.
export function previewOf(doc: DesignDocument): ProjectPreview {
  const page = doc.pages[0];
  if (!page) return null;
  const root =
    childrenOf(doc.nodes, null, page.id).find(
      (node) => node.type === "frame" && !node.props.isComponent,
    ) ?? childrenOf(doc.nodes, null, page.id)[0];
  if (!root) return null;
  const ids = new Set<string>();
  const add = (id: string) => {
    if (ids.has(id)) return;
    ids.add(id);
    for (const inside of descendantIds(doc.nodes, id)) ids.add(inside);
    for (const node of doc.nodes) {
      if (
        ids.has(node.id) &&
        node.props.componentId &&
        !ids.has(node.props.componentId)
      )
        add(node.props.componentId);
    }
  };
  add(root.id);
  return {
    rootId: root.id,
    nodes: doc.nodes.filter((node) => ids.has(node.id)),
    tokens: doc.tokens,
  };
}
