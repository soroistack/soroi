import { useState } from "react";
import { demoEndpoint } from "~/features/landing/demo-api";
import { FrameworkSetup } from "~/features/own-site/components/FrameworkSetup";
import { frameworks } from "~/features/own-site/frameworks";
import { CallLine } from "~/features/reference/components/CallLine";
import { InputRow } from "~/features/reference/components/InputRow";

const endpoint = demoEndpoint("/bookings");

export function OwnSiteDemo() {
  const [framework, setFramework] = useState(frameworks[0]!);
  return (
    <div className="flex min-h-194 flex-col gap-6 sm:min-h-156">
      <FrameworkSetup framework={framework} onPick={setFramework} />
      <div className="bg-raised rounded-panel flex flex-col gap-4 p-5">
        <p className="text-fg-muted font-mono text-xs">
          vosusaunad.test
          <span className="text-accent">{framework.address}</span>
        </p>
        <div className="flex flex-col items-start gap-1">
          <p className="font-display font-medium">{endpoint.name}</p>
          <CallLine method={endpoint.method} path={endpoint.path} />
        </div>
        <ul className="-my-3 grid gap-x-8 sm:grid-cols-3">
          {endpoint.body!.fields!.map((field) => (
            <InputRow key={field.name} input={field} />
          ))}
        </ul>
      </div>
    </div>
  );
}
