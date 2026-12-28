import type { IssueFields, StoredEvent } from "~/features/issues/activity";
import { useState } from "react";
import { changesOf, eventWrites } from "~/features/issues/activity";
import { ActivityEvent } from "~/features/issues/components/ActivityEvent";
import { AssigneePicker } from "~/features/issues/components/AssigneePicker";
import { CommentItem } from "~/features/issues/components/CommentItem";
import { IssueProperty } from "~/features/issues/components/IssueProperty";
import { LabelsPicker } from "~/features/issues/components/LabelsPicker";
import { PriorityPicker } from "~/features/issues/components/PriorityPicker";
import { StatusPicker } from "~/features/issues/components/StatusPicker";
import { useBoardData } from "~/features/issues/use-board-data";
import { DEMO_NOW, hoursAgo, sunday } from "~/features/landing/demo-workspace";

const moved = (
  id: string,
  actorId: string,
  from: string,
  to: string,
  hours: number,
): StoredEvent => ({
  id,
  actorId,
  kind: "status",
  from,
  to,
  createdAt: hoursAgo(hours),
});

const before = [
  moved("start", "liis", "todo", "in progress", 76),
  moved("review", "liis", "in progress", "in review", 50),
];
const comment = {
  id: "comment",
  authorId: "rasmus",
  body: "Booked a Sunday on my phone and it holds. Good to go.",
  createdAt: hoursAgo(28),
  edited: false,
};
const after = [moved("done", "rasmus", "in review", "done", 26)];

// The issue of the hero with its pickers and its activity. A change gets its line right away.
export function HistoryDemo() {
  const { overview, lookup } = useBoardData();
  const [issue, setIssue] = useState<IssueFields>(sunday);
  const [events, setEvents] = useState(after);

  function save(next: Partial<IssueFields>) {
    const now = new Date(DEMO_NOW);
    let list = events;
    for (const change of changesOf(issue, next)) {
      const recent = list.filter((e) => e.actorId === "you").reverse();
      for (const write of eventWrites(change, "you", recent, now)) {
        if (write.action === "insert")
          list = [
            ...list,
            {
              ...write.change,
              id: `${write.change.kind}-${list.length}-${write.change.to}`,
              actorId: "you",
              createdAt: now,
            },
          ];
        else if (write.action === "delete")
          list = list.filter((e) => e.id !== write.id);
        else
          list = list.map((e) =>
            e.id === write.id ? { ...e, to: write.to } : e,
          );
      }
    }
    setEvents(list);
    setIssue({ ...issue, ...next });
  }

  return (
    <div className="flex flex-col gap-5">
      <p className="flex flex-wrap items-baseline gap-x-3 text-lg font-medium">
        <span className="text-fg-subtle font-mono text-sm font-normal">
          {sunday.identifier}
        </span>
        {issue.title}
      </p>
      <div className="bg-raised/60 rounded-panel grid grid-cols-2 gap-1 p-2 sm:grid-cols-4">
        <IssueProperty name="Status">
          <StatusPicker
            look="row"
            states={overview.states}
            value={issue.stateId}
            onChange={(stateId) => save({ stateId })}
          />
        </IssueProperty>
        <IssueProperty name="Priority">
          <PriorityPicker
            look="row"
            value={issue.priority}
            onChange={(priority) => save({ priority })}
          />
        </IssueProperty>
        <IssueProperty name="Assignee">
          <AssigneePicker
            look="row"
            members={overview.members}
            value={issue.assigneeId}
            viewerId=""
            onChange={(assigneeId) => save({ assigneeId })}
          />
        </IssueProperty>
        <IssueProperty name="Labels">
          <LabelsPicker
            look="row"
            labels={overview.labels}
            value={issue.labelIds}
            onChange={(labelIds) => save({ labelIds })}
          />
        </IssueProperty>
      </div>
      <ol
        aria-live="polite"
        className="issues-history flex min-h-72 flex-col gap-4"
      >
        <ActivityEvent
          lookup={lookup}
          event={{
            id: "created",
            actorId: "mari",
            kind: "created",
            from: null,
            to: null,
            createdAt: hoursAgo(98),
          }}
        />
        {before.map((event) => (
          <ActivityEvent key={event.id} event={event} lookup={lookup} />
        ))}
        <CommentItem
          comment={comment}
          lookup={lookup}
          canDelete={false}
          onDelete={() => undefined}
        />
        {events.map((event) => (
          <ActivityEvent key={event.id} event={event} lookup={lookup} />
        ))}
      </ol>
    </div>
  );
}
