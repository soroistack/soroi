import type { CSSProperties, ReactNode } from "react";
import type { PageSize } from "~/features/documents/page-setup";
import { PAGE_GAP_PX, pagePx } from "~/features/documents/page-setup";

// The sheets of paper behind the text. CSS draws one white page per page height, with a gap
// between pages; `pages` comes from the pagination and adds page numbers in the bottom margin.
export function Paper({
  pageSize,
  pages,
  children,
}: {
  pageSize: PageSize;
  pages: number;
  children: ReactNode;
}) {
  const page = pagePx(pageSize);
  const vars = {
    "--page-w": `${page.width}px`,
    "--page-h": `${page.height}px`,
    "--page-margin": `${page.margin}px`,
    "--page-gap": `${PAGE_GAP_PX}px`,
  } as CSSProperties;
  return (
    <div className="paper-shadow">
      <div className="paper" style={vars}>
        {children}
        {pages > 1
          ? Array.from({ length: pages }, (_, i) => (
              <span
                key={i}
                aria-hidden
                className="page-number"
                style={{
                  top:
                    i * (page.height + PAGE_GAP_PX) +
                    page.height -
                    page.margin / 2,
                }}
              >
                {i + 1}
              </span>
            ))
          : null}
      </div>
    </div>
  );
}
