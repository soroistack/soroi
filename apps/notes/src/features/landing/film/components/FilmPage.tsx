import type { FilmScene } from "~/features/landing/film/film-script";
import { cn } from "@soroi/ui";
import { DemoBacklinks } from "~/features/landing/components/DemoBacklinks";
import { pageTitles, weekend } from "~/features/landing/demo-pages";
import { linkedPage } from "~/features/landing/film/film-script";
import map from "~/features/landing/map.webp";
import { DocView } from "~/features/pages/components/DocView";
import { LinkMenu } from "~/features/pages/components/LinkMenu";
import { linkCandidates } from "~/features/pages/link-candidates";
import { Sheet } from "~/ui/Sheet";

const PAGES = pageTitles.map((title) => ({ id: title, title }));

export function FilmPage({ scene }: { scene: FilmScene }) {
  if (scene.page === "packing")
    return (
      <div className="film-dive">
        <Sheet className="flex flex-col gap-7 px-16 py-14">
          <span className="font-display text-4xl leading-tight font-medium tracking-tight">
            {linkedPage.title}
          </span>
          <DocView doc={linkedPage.doc} renderPageLink={() => null} />
          <DemoBacklinks titles={[weekend.title]} />
        </Sheet>
      </div>
    );
  const inTitle = scene.before === "";
  return (
    <Sheet className="flex min-h-190 flex-col gap-7 px-16 py-14">
      <span
        className={cn(
          "font-display text-4xl leading-tight font-medium tracking-tight",
          scene.title === "" && "text-fg-subtle/70",
        )}
      >
        {scene.title === "" ? <span className="film-caret" /> : null}
        {scene.title || "Untitled"}
        {scene.title && inTitle ? <span className="film-caret" /> : null}
      </span>
      <div className="doc">
        <div>
          {scene.before}
          {scene.query === null ? null : (
            <span className="relative">
              [[{scene.query}
              <span className="absolute top-full left-0 mt-1.5">
                <LinkMenu
                  items={linkCandidates(PAGES, scene.query, weekend.title)}
                  index={0}
                  onPick={() => undefined}
                />
              </span>
            </span>
          )}
          {scene.linked ? (
            <span className="film-chip">
              <span className="page-link">{linkedPage.title}</span>
            </span>
          ) : null}
          {scene.after}
          {inTitle || scene.map ? null : <span className="film-caret" />}
        </div>
        <img
          src={map}
          alt=""
          className={cn("w-full", scene.map ? "animate-pop-in" : "opacity-0")}
        />
      </div>
    </Sheet>
  );
}
