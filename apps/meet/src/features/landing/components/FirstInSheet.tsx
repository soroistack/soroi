import { NameTag } from "~/features/room/components/NameTag";
import { TopBarView } from "~/features/room/components/TopBarView";

// The last section: a call that has just started, with one tile and nobody else in it.
export function FirstInSheet({ signInHref }: { signInHref: string }) {
  return (
    <section
      id="first"
      data-sheet="first"
      className="mx-auto w-full max-w-6xl scroll-mt-10"
    >
      <div className="meet-window">
        <div inert>
          <TopBarView title="Meeting" code="abc-defg-hij" people={1} />
        </div>
        <div className="rounded-panel bg-surface relative m-3 flex flex-1 flex-col items-center justify-center gap-10 px-4 py-20 text-center">
          <h2 className="trail-title font-display font-semibold">
            You are the first one in
          </h2>
          <a
            href={signInHref}
            className="rounded-control bg-accent text-accent-ink inline-flex h-14 items-center px-8 text-lg font-semibold transition-opacity duration-150 hover:opacity-85"
          >
            Sign in
          </a>
          <NameTag name="You" speaking />
        </div>
      </div>
    </section>
  );
}
