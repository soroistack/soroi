import type { ExceptionInfo, StackFrame } from "~/features/events/event-types";
import { useState } from "react";
import { FrameItem } from "~/features/issues/components/FrameItem";
import { Panel } from "~/features/issues/components/Panel";

type Group =
  | { inApp: true; frame: StackFrame; index: number }
  | { inApp: false; frames: StackFrame[] };

// Library frames between app frames fold into one row, so the app's own code stands out.
function groupFrames(frames: StackFrame[]): Group[] {
  const groups: Group[] = [];
  frames.forEach((frame, index) => {
    const last = groups[groups.length - 1];
    if (frame.inApp) groups.push({ inApp: true, frame, index });
    else if (last && !last.inApp) last.frames.push(frame);
    else groups.push({ inApp: false, frames: [frame] });
  });
  return groups;
}

export function StackTrace({ exception }: { exception: ExceptionInfo }) {
  const [showAll, setShowAll] = useState(false);
  const firstInApp = exception.frames.findIndex((frame) => frame.inApp);
  const groups = groupFrames(exception.frames);

  return (
    <Panel
      title="Stack trace"
      aside={exception.frames.length > 0 ? "Newest call first" : null}
    >
      <div className="rounded-control border-line bg-surface flex flex-col overflow-hidden border">
        <div className="border-line border-b px-4 py-3">
          <p className="font-mono text-sm break-words">
            <span className="text-danger font-medium">{exception.type}</span>
            {exception.message ? (
              <span className="text-fg-muted">: {exception.message}</span>
            ) : null}
          </p>
        </div>
        {exception.frames.length === 0 ? (
          <p className="text-caption text-fg-subtle px-4 py-3">
            No stack trace. The error was thrown outside the app's code, or the
            runtime did not give one.
          </p>
        ) : (
          <ul className="divide-line flex flex-col divide-y">
            {groups.map((group, groupIndex) =>
              group.inApp ? (
                <li key={groupIndex}>
                  <FrameItem
                    frame={group.frame}
                    defaultOpen={group.index === firstInApp}
                  />
                </li>
              ) : showAll ? (
                group.frames.map((frame, index) => (
                  <li key={`${groupIndex}-${index}`}>
                    <FrameItem frame={frame} defaultOpen={false} />
                  </li>
                ))
              ) : (
                <li key={groupIndex}>
                  <button
                    type="button"
                    onClick={() => setShowAll(true)}
                    className="text-caption text-fg-subtle hover:text-fg w-full cursor-pointer px-4 py-2 text-left"
                  >
                    {group.frames.length} library{" "}
                    {group.frames.length === 1 ? "frame" : "frames"}
                  </button>
                </li>
              ),
            )}
          </ul>
        )}
      </div>
    </Panel>
  );
}
