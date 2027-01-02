import { DocView } from "~/features/documents/components/DocView";
import { offerPages } from "~/features/landing/demo-offer";

// Hidden on the screen. "PDF or print" shows it on paper in place of the landing page.
export function PrintedOffer() {
  return (
    <div aria-hidden className="docs-print paper">
      {offerPages.map((page, i) => (
        <DocView key={i} doc={page} />
      ))}
    </div>
  );
}
