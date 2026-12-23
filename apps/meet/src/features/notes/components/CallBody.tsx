import type { JoinedCall } from "~/features/room/components/Lobby";
import { useState } from "react";
import { BoardView } from "~/features/notes/components/BoardView";
import { NotesButton } from "~/features/notes/components/NotesButton";
import { NotesPanel } from "~/features/notes/components/NotesPanel";
import { TranscriptBar } from "~/features/notes/components/TranscriptBar";
import { useCallNotes } from "~/features/notes/components/use-call-notes";
import { CallStage } from "~/features/room/components/CallStage";
import { ControlBar } from "~/features/room/components/ControlBar";

// Everything under the top bar of a call: people, whiteboard, the panel and the controls.
export function CallBody({
  call,
  code,
  member,
}: {
  call: JoinedCall;
  code: string;
  member: boolean;
}) {
  const [open, setOpen] = useState(false);
  const notes = useCallNotes(call.ticket, open);
  return (
    <>
      <TranscriptBar notes={notes} />
      <div className="relative flex min-h-0 flex-1">
        <CallStage
          board={
            notes.boardOn ? (
              <BoardView board={notes.board} className="flex-1" />
            ) : null
          }
        />
        {open ? (
          <NotesPanel
            notes={notes}
            ticket={call.ticket}
            code={code}
            member={member}
            onClose={() => setOpen(false)}
          />
        ) : null}
      </div>
      <ControlBar
        extra={
          <NotesButton open={open} onClick={() => setOpen((value) => !value)} />
        }
      />
    </>
  );
}
