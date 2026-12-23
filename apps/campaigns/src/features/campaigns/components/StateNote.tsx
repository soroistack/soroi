import type { CampaignView } from "~/features/campaigns/server/service";
import { useMoment } from "~/features/clock/use-moment";

/** One line on where the campaign stands. */
export function StateNote({ campaign }: { campaign: CampaignView }) {
  const moment = useMoment();
  const { status, results, note, holdUntil } = campaign;
  const people = `${results.total} ${results.total === 1 ? "person" : "people"}`;
  const lines = {
    draft: "",
    scheduled: campaign.scheduledAt
      ? `Goes out ${moment(campaign.scheduledAt)}`
      : "",
    sending: holdUntil
      ? `${note} Goes on ${moment(holdUntil)}.`
      : `To ${people}`,
    paused: note || "Nobody new gets it until you go on.",
    sent: campaign.startedAt
      ? `${moment(campaign.startedAt)}, to ${people}`
      : "",
  };
  return <p className="text-fg-muted text-sm tabular-nums">{lines[status]}</p>;
}
