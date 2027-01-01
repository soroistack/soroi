import { useState } from "react";
import { endpointKey } from "~/features/api-doc/api-doc";
import { demoApi, demoEndpoints } from "~/features/landing/demo-api";
import { ChoiceRow } from "~/features/publishing/components/ChoiceRow";
import { keptPrivate, publicApi } from "~/features/publishing/public-doc";
import { MethodTag } from "~/features/reference/components/MethodTag";

const START = ["PUT /admin/prices", "POST /admin/refunds"];

// The reader decides what goes out. The same rule as in the app builds the page.
export function PublicDemo() {
  const [leftOut, setLeftOut] = useState(START);
  const choices = { leftOut, publicServers: ["https://api.vosusaunad.test"] };
  const open = publicApi(demoApi, choices);
  const kept = keptPrivate(demoApi, choices);
  return (
    <div className="flex flex-col gap-6">
      <div>
        {demoEndpoints.map((endpoint) => {
          const key = endpointKey(endpoint);
          return (
            <ChoiceRow
              key={key}
              checked={!leftOut.includes(key)}
              onChange={(shown) =>
                setLeftOut((old) =>
                  shown ? old.filter((item) => item !== key) : [...old, key],
                )
              }
            >
              <span>{endpoint.name}</span>
              <MethodTag method={endpoint.method} className="text-xs" />
            </ChoiceRow>
          );
        })}
      </div>
      <div
        aria-live="polite"
        className="bg-raised rounded-panel grid min-h-100 content-start gap-x-10 gap-y-6 p-5 sm:min-h-72 sm:grid-cols-2"
      >
        <p className="font-display font-medium sm:col-span-2">{open.name}</p>
        <div className="flex flex-col gap-2 text-sm">
          <p className="text-fg-subtle text-caption">Endpoints</p>
          {open.endpoints.length > 0 ? (
            <ul className="flex flex-col gap-1.5">
              {open.endpoints.map((endpoint) => (
                <li key={endpointKey(endpoint)}>{endpoint.name}</li>
              ))}
            </ul>
          ) : (
            <p className="text-fg-muted">Nothing yet</p>
          )}
        </div>
        <div className="flex flex-col gap-2 text-sm">
          <p className="text-fg-subtle text-caption">Guides</p>
          {open.flows.length > 0 ? (
            <ul className="flex flex-col gap-1.5">
              {open.flows.map((flow) => (
                <li key={flow.id}>{flow.name}</li>
              ))}
            </ul>
          ) : (
            <p className="text-fg-muted">
              A guide stays home when one of its calls is private
            </p>
          )}
        </div>
        <p className="text-fg-muted text-caption sm:col-span-2">
          Never on the page: {kept.sources} links to the code and the staging
          server.
        </p>
      </div>
    </div>
  );
}
