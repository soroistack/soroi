import type { ReactNode } from "react";
import type { DocNode } from "~/features/documents/doc";
import { DocView } from "~/features/documents/components/DocView";

// One A4 page of the film. Everything on it scales with its width.
export function HeroPage({
  doc,
  number,
  writing,
  children,
}: {
  doc: DocNode;
  number: number | null;
  writing: boolean;
  children?: ReactNode;
}) {
  return (
    <div className="docs-page">
      <div className="docs-page-text" data-writing={writing || undefined}>
        <DocView doc={doc} />
        {children}
      </div>
      {number === null ? null : (
        <span className="docs-page-number">{number}</span>
      )}
    </div>
  );
}
