import { cn } from "@soroi/ui";
import { pageTitles, weekend } from "~/features/landing/demo-pages";
import { LINES } from "~/features/landing/trail/trail-script";
import { LinkMenu } from "~/features/pages/components/LinkMenu";
import { linkCandidates } from "~/features/pages/link-candidates";

const PAGES = pageTitles.map((title) => ({ id: title, title }));

// One line of the page. Text that is not typed yet is invisible, so nothing moves while it fills.
export function TrailHubLine({
  line,
  typed,
  search,
  linked,
  onOpen,
}: {
  line: (typeof LINES)[number];
  typed: number;
  search: string | null;
  linked: boolean;
  onOpen: () => void;
}) {
  const text = linked ? line.text : line.text.slice(0, typed);
  const writing = !linked && typed > 0;
  return (
    <li className={cn(!linked && !writing && "marker:text-transparent")}>
      {text}
      {writing && search === null ? <span className="trail-caret" /> : null}
      <span className="invisible">{line.text.slice(text.length)}</span>
      <span className="relative inline-block">
        <button
          type="button"
          onClick={onOpen}
          data-link={line.page.id}
          data-linked={linked || undefined}
          className="trail-link"
        >
          {line.page.title}
        </button>
        {search === null ? null : (
          <span aria-hidden className="absolute top-0 left-0 z-20">
            [[{search}
            <span className="trail-caret" />
            <span className="absolute top-full -left-4 mt-1 sm:left-0">
              <LinkMenu
                items={linkCandidates(PAGES, search, weekend.title).slice(0, 4)}
                index={0}
                onPick={() => undefined}
              />
            </span>
          </span>
        )}
      </span>
    </li>
  );
}
