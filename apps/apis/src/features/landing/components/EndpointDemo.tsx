import { useState } from "react";
import { PickButton } from "~/features/landing/components/PickButton";
import { demoEndpoints, demoOutline } from "~/features/landing/demo-api";
import { AnswerExample } from "~/features/reference/components/AnswerExample";
import { InputRow } from "~/features/reference/components/InputRow";
import { RequestCode } from "~/features/reference/components/RequestCode";

const endpoints = demoEndpoints.slice(0, 3);

export function EndpointDemo() {
  const [endpoint, setEndpoint] = useState(endpoints[1]!);
  const inputs = [...(endpoint.params ?? []), ...(endpoint.body?.fields ?? [])];
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap gap-1">
        {endpoints.map((item) => (
          <PickButton
            key={item.name}
            picked={item === endpoint}
            onPick={() => setEndpoint(item)}
          >
            {item.name}
          </PickButton>
        ))}
      </div>
      <div
        key={endpoint.name}
        className="apis-step flex min-h-168 flex-col gap-4 sm:min-h-152"
      >
        <ul className="-mt-3 grid gap-x-8 sm:grid-cols-2">
          {inputs.map((input) => (
            <InputRow key={input.name} input={input} />
          ))}
        </ul>
        <RequestCode endpoint={endpoint} outline={demoOutline} />
        <AnswerExample responses={endpoint.responses ?? []} />
      </div>
    </div>
  );
}
