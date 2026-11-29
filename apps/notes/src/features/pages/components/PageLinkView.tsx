import type { NodeViewProps } from "@tiptap/react";
import { NodeViewWrapper } from "@tiptap/react";
import { PageLinkChip } from "~/features/pages/components/PageLinkChip";

export function PageLinkView({ node }: NodeViewProps) {
  return (
    <NodeViewWrapper as="span">
      <PageLinkChip id={String(node.attrs.id)} />
    </NodeViewWrapper>
  );
}
