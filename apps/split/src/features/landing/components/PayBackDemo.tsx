import { useState } from "react";
import { Avatar, Button } from "@soroi/ui";
import { ArrowDown, CircleCheck } from "lucide-react";
import { dinnerPayment, trip } from "~/features/landing/demo-trip";
import { amountText, formatMoney } from "~/features/money/amount";
import { CopyRow } from "~/features/payments/components/CopyRow";
import { EpcQr } from "~/features/payments/components/EpcQr";
import { epcPayload, paymentReference } from "~/features/payments/pay-details";

const { amount } = dinnerPayment;
const reference = paymentReference(trip.name);

// The IBAN has no valid check digits, so a banking app refuses this code and nobody pays by mistake.
const code = epcPayload({
  name: "Liis Tamm",
  iban: "EE000000000000000000",
  minor: amount,
  currency: "EUR",
  reference,
})!;

export function PayBackDemo() {
  const [step, setStep] = useState<"open" | "paid" | "confirmed">("open");
  return (
    <div className="bg-raised/60 rounded-panel flex flex-col p-4 sm:p-6">
      <div className="bg-surface rounded-panel flex flex-col gap-4 p-4 sm:p-5">
        <p className="flex items-center gap-2.5 font-medium">
          <Avatar name="Toomas" email={null} />
          Toomas pays Liis
        </p>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:gap-6">
          <EpcQr text={code} />
          <div className="flex min-w-0 flex-1 flex-col gap-2">
            <CopyRow
              label="Amount"
              value={amountText(amount, "EUR")}
              display={formatMoney(amount, "EUR")}
              mono
            />
            <CopyRow label="Reference" value={reference} />
            <Button
              variant="primary"
              disabled={step !== "open"}
              onClick={() => setStep("paid")}
              className="mt-2 h-11"
            >
              Mark as paid
            </Button>
          </div>
        </div>
      </div>
      <ArrowDown
        data-on={step !== "open" || undefined}
        className="split-passed mx-auto my-2 size-5"
      />
      <div className="bg-surface rounded-panel flex min-h-32 flex-col gap-3 p-4 sm:min-h-28 sm:p-5">
        <p className="flex items-center gap-2.5 font-medium">
          <Avatar name="Liis" email={null} />
          {step === "open" ? "Liis" : "Did the money arrive?"}
        </p>
        <div
          aria-live="polite"
          className="flex min-h-9 flex-wrap items-center gap-x-3"
        >
          {step === "open" ? (
            <p className="text-fg-muted">
              Is still owed {formatMoney(amount, "EUR")}
            </p>
          ) : step === "paid" ? (
            <>
              <p className="flex-1">
                Toomas paid you{" "}
                <span className="font-medium tabular-nums">
                  {formatMoney(amount, "EUR")}
                </span>
              </p>
              <Button autoFocus onClick={() => setStep("confirmed")}>
                Confirm
              </Button>
            </>
          ) : (
            <>
              <p className="text-add flex flex-1 basis-60 items-center gap-2">
                <CircleCheck className="size-4 shrink-0" />
                You confirmed getting this payment.
              </p>
              <Button autoFocus variant="ghost" onClick={() => setStep("open")}>
                Start over
              </Button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
