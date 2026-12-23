import { useState } from "react";
import { Button } from "@soroi/ui";
import { Clock3 } from "lucide-react";
import { FixTimesDialog } from "~/features/entries/components/FixTimesDialog";

export function FixTimesButton({
  monday,
  timeZone,
}: {
  monday: string;
  timeZone: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="secondary" size="sm" onClick={() => setOpen(true)}>
        <Clock3 /> Fix times
      </Button>
      {open ? (
        <FixTimesDialog
          monday={monday}
          timeZone={timeZone}
          onClose={() => setOpen(false)}
        />
      ) : null}
    </>
  );
}
