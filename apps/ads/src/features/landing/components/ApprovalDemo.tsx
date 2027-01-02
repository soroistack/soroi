import { useState } from "react";
import { Button } from "@soroi/ui";
import { Check, RotateCcw, X } from "lucide-react";
import { changeText } from "~/features/changes/change-text";
import { CURRENCY } from "~/features/landing/demo-campaigns";
import { PlatformMark } from "~/features/platforms/components/PlatformMark";

const text = changeText(
  { kind: "budget", dailyBudget: 1_800 },
  { kind: "budget", dailyBudget: 2_400 },
  CURRENCY,
);

export function ApprovalDemo() {
  const [answer, setAnswer] = useState<"approved" | "rejected" | null>(null);
  return (
    <div className="bg-raised rounded-control mb-4 flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex flex-col gap-1">
        <p className="flex items-center gap-2 font-medium">
          <PlatformMark platform="google" />
          Spring service
        </p>
        <p className="text-sm">{text}</p>
        <p className="text-fg-subtle text-sm" aria-live="polite">
          {answer === "approved"
            ? "Approved by you. It runs now."
            : answer === "rejected"
              ? "Rejected by you. Nothing changed."
              : "Your agent asks"}
        </p>
      </div>
      {answer ? (
        <Button size="sm" variant="ghost" onClick={() => setAnswer(null)}>
          <RotateCcw />
          Ask again
        </Button>
      ) : (
        <div className="flex gap-2">
          <Button
            size="sm"
            variant="ghost"
            onClick={() => setAnswer("rejected")}
          >
            <X />
            Reject
          </Button>
          <Button
            size="sm"
            variant="primary"
            onClick={() => setAnswer("approved")}
          >
            <Check />
            Approve
          </Button>
        </div>
      )}
    </div>
  );
}
