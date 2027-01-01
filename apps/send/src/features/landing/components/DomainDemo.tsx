import { useState } from "react";
import { Button } from "@soroi/ui";
import { DomainState } from "~/features/domains/components/DomainState";
import { RecordItem } from "~/features/domains/components/RecordItem";
import { demoRecords } from "~/features/landing/demo-mails";

const notes = [
  "The records are set. New ones can take up to a day to show.",
  "Some required records are not found yet.",
  "The domain is confirmed. Your apps can send from it.",
];

// The records of a domain. Every check finds one more of them.
export function DomainDemo() {
  const [found, setFound] = useState(0);
  const [checking, setChecking] = useState(false);
  const confirmed = found === demoRecords.length;

  function check() {
    setChecking(true);
    setTimeout(() => {
      setChecking(false);
      setFound(found + 1);
    }, 700);
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center gap-3">
        <p className="mr-auto text-lg font-semibold">kaskjatamm.ee</p>
        <DomainState confirmed={confirmed} />
        {confirmed ? (
          <Button size="sm" onClick={() => setFound(0)}>
            Start over
          </Button>
        ) : (
          <Button
            size="sm"
            variant="primary"
            loading={checking}
            onClick={check}
          >
            Check DNS now
          </Button>
        )}
      </div>
      <p aria-live="polite" className="text-fg-muted text-sm">
        {notes[found]}
      </p>
      <ul className="flex flex-col gap-5">
        {demoRecords.map((record, index) => (
          <RecordItem
            key={record.name}
            record={{ ...record, state: index < found ? "found" : "pending" }}
          />
        ))}
      </ul>
      <p className="text-fg-muted text-sm">
        Two more signature records look the same. Three more are recommended:
        they help e-mail stay out of spam.
      </p>
    </div>
  );
}
