import type { EmailListItem } from "~/features/emails/server/service";
import { Link } from "@tanstack/react-router";
import { useMoment } from "~/features/clock/use-moment";
import { EmailSummary } from "~/features/emails/components/EmailSummary";

export function EmailRow({ item }: { item: EmailListItem }) {
  const moment = useMoment();
  return (
    <li>
      <Link
        to="/emails/$emailId"
        params={{ emailId: item.id }}
        className="hover:bg-raised/70 rounded-control block px-3 py-2.5 transition-colors"
      >
        <EmailSummary item={item} time={moment(item.createdAt)} />
      </Link>
    </li>
  );
}
