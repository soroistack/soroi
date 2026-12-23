import type { NoteNode } from "~/features/events/notes-markdown";

export function NoteText({ nodes }: { nodes: NoteNode[] }) {
  return nodes.map((node, index) => {
    if (node.type === "text") return node.text;
    const children = <NoteText nodes={node.children} />;
    if (node.type === "bold") return <strong key={index}>{children}</strong>;
    if (node.type === "italic") return <em key={index}>{children}</em>;
    return (
      <a
        key={index}
        href={node.href}
        target="_blank"
        rel="noreferrer"
        className="text-accent hover:text-fg underline underline-offset-2 transition-colors"
      >
        {children}
      </a>
    );
  });
}
