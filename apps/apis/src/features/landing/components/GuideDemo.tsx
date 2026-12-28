import { useState } from "react";
import { endpointKey } from "~/features/api-doc/api-doc";
import { PickButton } from "~/features/landing/components/PickButton";
import {
  demoEndpoints,
  demoFlows,
  demoOutline,
} from "~/features/landing/demo-api";
import { AnswerExample } from "~/features/reference/components/AnswerExample";
import { RequestCode } from "~/features/reference/components/RequestCode";

const steps = demoFlows[0]!.steps!;

export function GuideDemo() {
  const [step, setStep] = useState(steps[0]!);
  const endpoint = demoEndpoints.find(
    (item) => endpointKey(item) === step.call,
  )!;
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col">
        {steps.map((item) => (
          <PickButton
            key={item.call}
            picked={item === step}
            onPick={() => setStep(item)}
          >
            {item.note}
          </PickButton>
        ))}
      </div>
      <div
        key={step.call}
        className="apis-step flex min-h-124 flex-col gap-4 sm:min-h-108"
      >
        <RequestCode
          endpoint={endpoint}
          outline={demoOutline}
          call={{ params: step.params }}
        />
        <AnswerExample responses={(endpoint.responses ?? []).slice(0, 1)} />
        {endpoint.save ? (
          <p className="text-fg-muted text-sm">
            The guide says to keep{" "}
            <code className="text-fg font-mono text-xs">body.id</code>, because
            the next call needs it.
          </p>
        ) : null}
      </div>
    </div>
  );
}
