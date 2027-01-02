import type { PageData, PagePostData } from "~/platform/router-types";
import { useState } from "react";
import { Button } from "@soroi/ui";
import { Link } from "@tanstack/react-router";
import { Rocket } from "lucide-react";
import { shortDay } from "~/features/clock/short-day";
import { formatCount } from "~/features/money/money";
import { BoostDialog } from "~/features/pages/components/BoostDialog";
import { BoostStatus } from "~/features/pages/components/BoostStatus";

export function PagePostRow({
  page,
  post,
  currency,
  resultName,
}: {
  page: PageData;
  post: PagePostData;
  currency: string;
  resultName: string;
}) {
  const [boosting, setBoosting] = useState(false);
  const latest = post.boosts.at(-1);
  const running = latest?.endDay != null && latest.endDay >= page.today;
  return (
    <li
      id={`post-${post.id}`}
      className="target:bg-raised/40 flex scroll-mt-24 flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between"
    >
      <div className="flex min-w-0 flex-col gap-1">
        <p className="line-clamp-2 text-sm whitespace-pre-line">{post.text}</p>
        <p className="text-fg-subtle text-caption">
          {shortDay(post.publishedDay)} · {formatCount(post.reactions)}{" "}
          reactions
        </p>
      </div>
      <div className="flex shrink-0 items-center gap-3">
        {latest ? (
          <BoostStatus
            boost={latest}
            today={page.today}
            currency={currency}
            resultName={resultName}
          />
        ) : null}
        {post.waiting ? (
          <Link
            to="/changes"
            className="text-warn text-sm font-medium hover:underline"
          >
            Boost waits for you
          </Link>
        ) : running ? null : (
          <Button size="sm" onClick={() => setBoosting(true)}>
            <Rocket />
            {latest ? "Boost again" : "Boost"}
          </Button>
        )}
      </div>
      {boosting ? (
        <BoostDialog
          page={page}
          post={post}
          currency={currency}
          onClose={() => setBoosting(false)}
        />
      ) : null}
    </li>
  );
}
