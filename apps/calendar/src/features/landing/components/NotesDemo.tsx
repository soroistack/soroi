import { useState } from "react";
import { MapPin } from "lucide-react";
import { NotesView } from "~/features/events/components/NotesView";
import { setCheck } from "~/features/events/notes-markdown";

const start = `Tickets are in Jaan's e-mail. Spare key: **ask Liis**.

- [x] Wool socks, two pairs
- [ ] Swimming things and a big towel
- [ ] Head torch
- [ ] Coffee, the good one
- [ ] Matches in a dry box`;

export function NotesDemo() {
  const [notes, setNotes] = useState(start);
  return (
    <div className="bg-surface rounded-panel flex flex-col gap-5 p-5 sm:p-7">
      <div className="flex flex-col gap-1">
        <p className="font-display text-xl font-medium tracking-tight">
          Bus to Võsu
        </p>
        <p className="text-fg-muted">Friday 26.02.2027, 16:20</p>
        <p className="text-fg-muted flex items-center gap-1.5">
          <MapPin className="text-accent size-4 shrink-0" />
          Tallinn coach station, platform 7
        </p>
      </div>
      <div className="demo-notes">
        <NotesView
          notes={notes}
          onCheck={(line, done) =>
            setNotes((current) => setCheck(current, line, done))
          }
        />
      </div>
    </div>
  );
}
