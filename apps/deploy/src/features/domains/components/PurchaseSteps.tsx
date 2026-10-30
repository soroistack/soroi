import { PURCHASE_STEPS } from "~/features/domains/domains";
import { StepMarker } from "~/features/operations/components/StepMarker";

interface PurchaseStepsProps {
  // running: the purchase runs on the server in one request, so every step shows as under way.
  state: "running" | "done";
  nameserversSet: boolean;
}

// Card charged → registering → nameservers set → active.
export function PurchaseSteps({ state, nameserversSet }: PurchaseStepsProps) {
  return (
    <ol className="flex flex-col gap-2" aria-live="polite">
      {PURCHASE_STEPS.map((step) => {
        const status =
          state === "running"
            ? "running"
            : step.key === "nameservers" && !nameserversSet
              ? "pending"
              : "done";
        return (
          <li key={step.key} className="flex items-center gap-3 text-sm">
            <StepMarker status={status} />
            <span className={status === "done" ? "text-fg" : "text-fg-muted"}>
              {step.key === "nameservers" && state === "done" && !nameserversSet
                ? "Nameservers: Orbit retries within the hour"
                : step.label}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
