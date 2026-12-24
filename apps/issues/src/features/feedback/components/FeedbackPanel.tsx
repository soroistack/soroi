import type { IssueDetail } from "~/features/issues/use-board-data";
import { feedbackKindNames } from "~/features/feedback/feedback";
import { monitorEventUrl } from "~/features/feedback/monitor-event-url";

const link = "text-accent transition-colors hover:underline";

// The user's own words, as plain text: they come from outside the workspace.
export function FeedbackPanel({
  feedback,
}: {
  feedback: NonNullable<IssueDetail["feedback"]>;
}) {
  const facts = [
    ...Object.entries(feedback.tags),
    ["release", feedback.release],
    ["environment", feedback.environment],
  ].filter(([, value]) => value);
  return (
    <section
      aria-label={feedbackKindNames[feedback.kind]}
      className="bg-raised/40 rounded-panel flex flex-col gap-3 p-4"
    >
      <p className="text-fg-muted text-sm">
        {feedbackKindNames[feedback.kind]} from a user of {feedback.source}
        {feedback.email && (
          <>
            {", "}
            <a href={`mailto:${feedback.email}`} className={link}>
              {feedback.email}
            </a>
          </>
        )}
      </p>
      <p className="max-w-prose text-sm leading-6 wrap-anywhere whitespace-pre-wrap">
        {feedback.message}
      </p>
      {facts.length > 0 && (
        <dl className="text-fg-subtle flex flex-wrap gap-x-4 gap-y-1 text-xs">
          {facts.map(([name, value]) => (
            <div key={name} className="flex min-w-0 gap-1.5">
              <dt>{name}</dt>
              <dd className="text-fg-muted min-w-0 wrap-anywhere">{value}</dd>
            </div>
          ))}
        </dl>
      )}
      {feedback.lastEventId && (
        <a
          href={monitorEventUrl(feedback.lastEventId)}
          target="_blank"
          rel="noreferrer"
          className={`${link} self-start text-sm`}
        >
          Open the last error in Soroi Monitor
        </a>
      )}
    </section>
  );
}
