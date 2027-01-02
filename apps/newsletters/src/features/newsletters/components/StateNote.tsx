import type { NewsletterView } from "~/features/newsletters/server/service";
import { useMoment } from "~/features/clock/use-moment";

export function StateNote({ newsletter }: { newsletter: NewsletterView }) {
  const moment = useMoment();
  const { status, results, note, holdUntil } = newsletter;
  const people = `${results.total} ${results.total === 1 ? "person" : "people"}`;
  const lines = {
    draft: "",
    scheduled: newsletter.scheduledAt
      ? `Goes out ${moment(newsletter.scheduledAt)}`
      : "",
    sending: holdUntil
      ? `${note} Goes on ${moment(holdUntil)}.`
      : `To ${people}`,
    paused: note || "Nobody new gets it until you go on.",
    sent: newsletter.startedAt
      ? `${moment(newsletter.startedAt)}, to ${people}`
      : "",
  };
  return lines[status];
}
