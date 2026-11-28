import type {
  DesignDocument,
  DesignNode,
  Token,
} from "~/features/design/design";

export type DocIndex = {
  byId: Map<string, DesignNode>;
  // Children per parent id, in drawing order. Top-level layers are under "page:<pageId>".
  children: Map<string, DesignNode[]>;
  tokens: Token[];
};

export function buildDocIndex(doc: DesignDocument): DocIndex {
  const byId = new Map<string, DesignNode>();
  const children = new Map<string, DesignNode[]>();
  for (const node of doc.nodes) {
    byId.set(node.id, node);
    const key = node.parentId ?? `page:${node.pageId}`;
    const list = children.get(key);
    if (list) list.push(node);
    else children.set(key, [node]);
  }
  for (const list of children.values())
    list.sort((a, b) => a.position - b.position);
  return { byId, children, tokens: doc.tokens };
}

export function childrenIn(index: DocIndex, parentId: string) {
  return index.children.get(parentId) ?? [];
}

export function pageRoots(index: DocIndex, pageId: string) {
  return index.children.get(`page:${pageId}`) ?? [];
}
