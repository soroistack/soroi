import type { CSSProperties } from "react";
import { useRef, useState } from "react";
import { emptyPlan } from "~/features/editing/edit-plan";
import { SearchPanel } from "~/features/editor/components/SearchPanel";
import { useSearch } from "~/features/editor/use-search";
import { DemoPage } from "~/features/landing/components/DemoPage";
import { LEASE, leasePages, leaseSources } from "~/features/landing/lease";

const { pages } = emptyPlan(leasePages.length);

// The search of the editor over a real lease. A click on a match moves the page to it.
export function SearchDemo() {
  const input = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("deposit");
  const [active, setActive] = useState<number | null>(null);
  const search = useSearch(leaseSources, pages, query);
  const results = query.trim() ? (search.data ?? []) : [];
  const shown = results[active ?? 0];
  const number = shown?.pageNumber ?? 1;
  const [x = 0, y = LEASE.height, width = 0] = shown?.rects[0] ?? [];

  return (
    <div className="pdf-well rounded-panel flex flex-col gap-3 p-3 sm:p-4">
      <div className="pdf-search">
        <SearchPanel
          inputRef={input}
          focus={false}
          query={query}
          onQuery={(text) => {
            setQuery(text);
            setActive(null);
          }}
          results={results}
          searching={search.isFetching}
          active={active}
          onPick={setActive}
          onClose={() => {
            setQuery("");
            setActive(null);
            input.current?.focus();
          }}
        />
      </div>
      <div
        role="img"
        aria-label={`Page ${number} of the lease`}
        className="pdf-window"
      >
        <div
          className="pdf-pan"
          style={
            {
              // A phone shows about half of the width: the left part or the right.
              "--x": (x + width) / LEASE.width < 0.6 ? 0.358 : 0.648,
              "--y": 1 - y / LEASE.height,
            } as CSSProperties
          }
        >
          <DemoPage size={LEASE} image={leasePages[number - 1]!}>
            {results
              .filter((hit) => hit.pageNumber === number)
              .map((hit) => (
                <g
                  key={hit.position}
                  fill={hit === shown ? "#ff7a00" : "#ffb347"}
                  opacity={hit === shown ? 0.5 : 0.35}
                >
                  {hit.rects.map((rect) => (
                    <rect
                      key={rect.join()}
                      x={rect[0]}
                      y={rect[1]}
                      width={rect[2]}
                      height={rect[3]}
                    />
                  ))}
                </g>
              ))}
          </DemoPage>
        </div>
      </div>
    </div>
  );
}
