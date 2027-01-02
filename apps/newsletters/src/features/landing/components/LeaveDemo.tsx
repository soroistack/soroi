import { useState } from "react";
import { Button } from "@soroi/ui";
import { CONTACT_LABELS } from "~/features/contacts/contact-status";

const ADDRESS = "grete.saar@kodupost.ee";

export function LeaveDemo() {
  const [hasLeft, setHasLeft] = useState(false);
  return (
    <div className="flex flex-col gap-5">
      <div
        aria-live="polite"
        className="bg-canvas rounded-panel flex min-h-72 flex-col items-start justify-center gap-6 px-6 py-8 sm:px-10"
      >
        <div className="flex flex-col gap-3">
          <p className="font-display text-title font-medium tracking-tight text-balance">
            {hasLeft
              ? "You are unsubscribed"
              : "Stop mail from Kask & Tamm Coffee?"}
          </p>
          <p className="text-fg-muted">
            {hasLeft
              ? `${ADDRESS} gets no more newsletters from Kask & Tamm Coffee.`
              : `${ADDRESS} gets no more newsletters. Receipts and other mail about your orders still come.`}
          </p>
        </div>
        {hasLeft ? (
          <Button onClick={() => setHasLeft(false)}>Try again</Button>
        ) : (
          <Button variant="primary" onClick={() => setHasLeft(true)}>
            Unsubscribe
          </Button>
        )}
      </div>
      <p className="flex justify-between gap-4 text-sm">
        <span className="min-w-0 truncate font-medium">{ADDRESS}</span>
        <span className="text-fg-muted shrink-0">
          {CONTACT_LABELS[hasLeft ? "unsubscribed" : "subscribed"]}
        </span>
      </p>
    </div>
  );
}
