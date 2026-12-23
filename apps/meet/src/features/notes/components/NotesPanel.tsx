import type { CallNotes } from "~/features/notes/components/use-call-notes";
import { cn, inputClasses } from "@soroi/ui";
import { X } from "lucide-react";
import { ConnectAgent } from "~/features/notes/components/ConnectAgent";
import { SwitchRow } from "~/features/notes/components/SwitchRow";
import { TranscriptLines } from "~/features/notes/components/TranscriptLines";
import { SPEECH_LANGUAGES } from "~/features/notes/speech";

export function NotesPanel({
  notes,
  ticket,
  code,
  member,
  onClose,
}: {
  notes: CallNotes;
  ticket: string;
  code: string;
  member: boolean;
  onClose: () => void;
}) {
  return (
    <aside
      aria-label="Transcript and AI"
      className="bg-surface rounded-panel m-3 flex min-h-0 shrink-0 flex-col gap-6 overflow-y-auto p-4 text-sm max-lg:absolute max-lg:inset-0 max-lg:z-10 lg:ml-0 lg:w-80"
    >
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-display text-base font-medium tracking-tight">
          Transcript and AI
        </h2>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="rounded-chip text-fg-muted hover:bg-raised hover:text-fg grid size-8 shrink-0 cursor-pointer place-items-center transition-colors"
        >
          <X className="size-4" />
        </button>
      </div>
      <section className="flex flex-col gap-3">
        <SwitchRow
          label="Transcript"
          hint="Each person's browser writes what they say. Everyone sees that it is on."
          on={notes.transcriptOn}
          onToggle={notes.toggleTranscript}
        />
        {notes.transcriptOn ? (
          <>
            <label className="flex items-center justify-between gap-3">
              <span className="text-fg-muted text-caption shrink-0">
                You speak
              </span>
              <select
                value={notes.lang}
                onChange={(event) => notes.setLang(event.target.value)}
                className={cn(inputClasses, "h-9 w-40")}
              >
                {SPEECH_LANGUAGES.map((item) => (
                  <option key={item.tag} value={item.tag}>
                    {item.name}
                  </option>
                ))}
              </select>
            </label>
            <TranscriptLines lines={notes.lines} />
          </>
        ) : null}
      </section>
      <SwitchRow
        label="Whiteboard"
        hint="An AI in the call draws it while you talk. Everyone sees it."
        on={notes.boardOn}
        onToggle={notes.toggleBoard}
      />
      <ConnectAgent ticket={ticket} code={code} member={member} />
    </aside>
  );
}
