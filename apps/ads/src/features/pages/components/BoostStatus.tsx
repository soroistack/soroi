import type { PagePostData } from "~/platform/router-types";
import { Link } from "@tanstack/react-router";
import { shortDay } from "~/features/clock/short-day";
import { formatCount, formatMoney } from "~/features/money/money";
import { resultWords } from "~/features/results/result-words";

// The latest boost of a post: running until when, or when it ran, and what it brought.
export function BoostStatus({
  boost,
  today,
  currency,
  resultName,
}: {
  boost: PagePostData["boosts"][number];
  today: string;
  currency: string;
  resultName: string;
}) {
  const words = resultWords(resultName);
  const running = boost.endDay !== null && boost.endDay >= today;
  return (
    <Link
      to="/c/$accountId/$campaignId"
      params={{ accountId: boost.accountId, campaignId: boost.campaignId }}
      className="hover:bg-raised/60 rounded-control -mx-2 flex flex-col px-2 py-1 text-sm sm:items-end"
    >
      <span className="flex items-center gap-1.5 font-medium">
        <span className={running ? "bg-good size-2 rounded-full" : "hidden"} />
        {running
          ? `Boosted until ${shortDay(boost.endDay ?? today)}`
          : `Boosted ${shortDay(boost.startDay)} to ${shortDay(boost.endDay ?? boost.startDay)}`}
      </span>
      <span className="text-fg-muted text-caption tabular-nums">
        {formatCount(boost.results)}{" "}
        {boost.results === 1 ? words.one : words.many} ·{" "}
        {formatMoney(boost.spend, currency)}
      </span>
    </Link>
  );
}
