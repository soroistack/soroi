import type { CallNotes } from "~/features/notes/components/use-call-notes";
import { Button } from "@soroi/ui";
import { Captions } from "lucide-react";

function textOf(notes: CallNotes) {
  if (!notes.supported)
    return "The transcript is on. This browser cannot write what you say. Chrome, Edge or Safari on a computer can.";
  if (notes.failed)
    return "The transcript is on, but this browser refused to turn your speech into text. Try another language or browser.";
  if (notes.choice === "yes") return "The transcript is on, with your words.";
  if (notes.choice === "no") return "The transcript is on, without your words.";
  return "The transcript is on. May your browser write what you say? Most browsers send the sound to their maker's speech service, for example Google for Chrome. Everyone in this call and in the meeting's workspace can read the text. It stays there until someone in the workspace deletes it.";
}

// Always visible while the transcript is on, so nobody is written down without knowing it.
export function TranscriptBar({ notes }: { notes: CallNotes }) {
  if (!notes.transcriptOn) return null;
  const { choice, setChoice } = notes;
  return (
    <div
      role="status"
      className="bg-raised rounded-control mx-3 mt-3 flex shrink-0 flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2"
    >
      <Captions className="text-accent size-4 shrink-0" />
      <p className="text-caption min-w-0 flex-1 basis-64">{textOf(notes)}</p>
      {notes.supported ? (
        <div className="flex gap-2">
          {choice === "yes" ? null : (
            <Button
              size="sm"
              variant={choice ? "ghost" : "primary"}
              onClick={() => setChoice("yes")}
            >
              Write my words
            </Button>
          )}
          {choice === "no" ? null : (
            <Button size="sm" variant="ghost" onClick={() => setChoice("no")}>
              Leave me out
            </Button>
          )}
        </div>
      ) : null}
    </div>
  );
}
