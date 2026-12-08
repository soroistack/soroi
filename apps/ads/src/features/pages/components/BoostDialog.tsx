import type { PageData, PagePostData } from "~/platform/router-types";
import { useState } from "react";
import { Button, Modal, cn, inputClasses } from "@soroi/ui";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { addDays } from "~/features/clock/days";
import { shortDay } from "~/features/clock/short-day";
import { formatMoney, parseMoney } from "~/features/money/money";
import { NetworkMark } from "~/features/pages/components/NetworkMark";
import { useTRPC } from "~/platform/trpc-client";

const LENGTHS = [3, 7, 14, 30];

// A boost runs from today for a few days with a daily budget, then stops by itself.
export function BoostDialog({
  page,
  post,
  currency,
  onClose,
}: {
  page: PageData;
  post: PagePostData;
  currency: string;
  onClose: () => void;
}) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const [text, setText] = useState("10");
  const [days, setDays] = useState(7);
  const cents = parseMoney(text);
  const valid = cents !== null && cents >= 100;
  const boost = useMutation(
    trpc.pages.boost.mutationOptions({
      onSuccess: async () => {
        await queryClient.invalidateQueries();
        toast.success("The boost runs.");
        onClose();
      },
      onError: (error) => toast.error(error.message),
    }),
  );
  return (
    <Modal title="Boost a post" onClose={onClose}>
      <form
        className="flex flex-col gap-5"
        onSubmit={(event) => {
          event.preventDefault();
          if (!valid) return;
          boost.mutate({
            accountId: page.accountId,
            postId: post.id,
            dailyBudget: cents,
            days,
          });
        }}
      >
        <div className="bg-raised/60 rounded-control flex flex-col gap-2 p-4">
          <p className="text-fg-muted flex items-center gap-2 text-sm">
            <NetworkMark network={page.network} />
            {page.name} · {shortDay(post.publishedDay)}
          </p>
          <p className="text-sm whitespace-pre-line">{post.text}</p>
        </div>
        <label className="flex flex-col gap-1.5">
          <span className="text-sm font-medium">
            Daily budget in {currency}
          </span>
          <input
            inputMode="decimal"
            value={text}
            onChange={(event) => setText(event.target.value)}
            aria-invalid={!valid}
            className={cn(inputClasses, "h-10 w-36 tabular-nums")}
          />
        </label>
        <fieldset className="flex flex-col gap-1.5">
          <legend className="mb-1.5 text-sm font-medium">Days</legend>
          <div className="bg-raised/60 rounded-control flex w-fit p-0.5">
            {LENGTHS.map((length) => (
              <button
                key={length}
                type="button"
                onClick={() => setDays(length)}
                className={cn(
                  "rounded-chip px-3 py-1 text-sm font-medium tabular-nums transition-colors",
                  length === days
                    ? "bg-surface text-fg shadow-highlight"
                    : "text-fg-muted hover:text-fg",
                )}
              >
                {length}
              </button>
            ))}
          </div>
        </fieldset>
        <p className="text-fg-muted text-sm">
          {valid
            ? `${formatMoney(cents * days, currency)} in total. It stops by itself on ${shortDay(addDays(page.today, days - 1))}.`
            : "A daily budget is at least 1."}
        </p>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button
            type="submit"
            variant="primary"
            disabled={!valid || boost.isPending}
          >
            Boost
          </Button>
        </div>
      </form>
    </Modal>
  );
}
