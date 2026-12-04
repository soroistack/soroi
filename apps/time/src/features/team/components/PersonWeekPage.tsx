import { useState } from "react";
import { Button, Modal, PageHeader } from "@soroi/ui";
import { Link } from "@tanstack/react-router";
import { ArrowLeft, MessageCircleQuestion } from "lucide-react";
import {
  addDays,
  formatRange,
  localDate,
  mondayOf,
} from "~/features/clock/zone";
import { ManualEntryForm } from "~/features/entries/components/ManualEntryForm";
import { WeekView } from "~/features/entries/components/WeekView";
import { useMembers } from "~/features/members/components/use-members";
import { AskForm } from "~/features/questions/components/AskForm";
import { useSession } from "~/features/session/components/use-session";

// An admin looks at one person's week: fix entries, add a forgotten one, or ask about the week.
export function PersonWeekPage({
  userId,
  week,
}: {
  userId: string;
  week?: string;
}) {
  const { nameOf } = useMembers();
  const { timeZone } = useSession();
  const [dialog, setDialog] = useState<"ask" | "add" | null>(null);
  const monday = week ?? mondayOf(localDate(new Date(), timeZone));
  const sunday = addDays(monday, 6);
  const name = nameOf(userId);
  return (
    <>
      <Link
        to="/team"
        search={{ week }}
        className="text-fg-muted hover:text-fg -mb-4 flex w-fit items-center gap-1.5 text-sm"
      >
        <ArrowLeft className="size-4" /> Team
      </Link>
      <PageHeader
        title={name}
        actions={
          <>
            <Button variant="secondary" onClick={() => setDialog("add")}>
              Add an entry
            </Button>
            <Button variant="secondary" onClick={() => setDialog("ask")}>
              <MessageCircleQuestion /> Ask about this week
            </Button>
          </>
        }
      />
      <WeekView week={week} userId={userId} own={false} />
      {dialog === "ask" ? (
        <Modal
          title={`Ask ${name} about ${formatRange(monday, sunday)}`}
          onClose={() => setDialog(null)}
        >
          <AskForm
            target={{ personId: userId, from: monday, to: sunday }}
            placeholder="For example: Tuesday has no hours. Did you forget the timer?"
            onCancel={() => setDialog(null)}
          />
        </Modal>
      ) : null}
      {dialog === "add" ? (
        <Modal
          title={`Add an entry for ${name}`}
          onClose={() => setDialog(null)}
          wide
        >
          <ManualEntryForm userId={userId} />
        </Modal>
      ) : null}
    </>
  );
}
