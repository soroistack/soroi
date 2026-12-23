import { PriorityIcon } from "~/features/issues/components/PriorityIcon";
import { StateIcon } from "~/features/issues/components/StateIcon";
import { Avatar } from "~/ui/Avatar";
import { Icon } from "~/ui/Icon";
import { panel } from "~/ui/panel";

const chip =
  "rounded-control bg-raised/60 text-fg-muted inline-flex h-11 items-center gap-2.5 px-4";

// The empty New issue dialog of the app, as the last sheet.
export function NewIssueSheet({ signInHref }: { signInHref: string }) {
  return (
    <section id="new" data-sheet="new" className="mx-auto w-full max-w-4xl">
      <div
        className={`${panel} shadow-menu flex flex-col gap-10 px-6 pt-14 pb-10 sm:px-16 sm:pt-20 sm:pb-14`}
      >
        <h2 className="trail-title font-display font-semibold">
          <span className="trail-caret trail-blink" />
          New issue
        </h2>
        <div className="flex flex-wrap items-center gap-2.5">
          <span className={chip}>
            <StateIcon kind="unstarted" tone="gray" className="size-4" />
            Todo
          </span>
          <span className={chip}>
            <PriorityIcon priority={0} className="size-4" />
            No priority
          </span>
          <span className={chip}>
            <Avatar user={null} />
            No assignee
          </span>
          <span className={chip}>
            <Icon name="tag" />
            Labels
          </span>
          <a
            href={signInHref}
            className="rounded-control bg-accent text-accent-ink inline-flex h-14 items-center px-8 text-lg font-semibold transition-opacity duration-150 hover:opacity-85 max-sm:mt-6 sm:ml-auto"
          >
            Sign in
          </a>
        </div>
      </div>
    </section>
  );
}
