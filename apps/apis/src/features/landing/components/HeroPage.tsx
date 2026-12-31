import type { HeroScene } from "~/features/landing/hero-script";
import { cn } from "@soroi/ui";
import { demoEndpoint, demoOutline } from "~/features/landing/demo-api";
import { CallLine } from "~/features/reference/components/CallLine";
import { InputRow } from "~/features/reference/components/InputRow";
import { curlFor } from "~/features/reference/curl";

const endpoint = demoEndpoint("/bookings");
const curl = curlFor(endpoint, {
  server: demoOutline.servers[0]!.url,
  headers: demoOutline.headers,
});
const start = curl.indexOf("{\n") + 1;

// The page of the endpoint, as the team and the customers read it.
export function HeroPage({ scene }: { scene: HeroScene }) {
  return (
    <div
      data-sheet="docs"
      className="rounded-panel bg-surface shadow-menu grid gap-x-10 gap-y-6 px-4 py-6 sm:grid-cols-2 sm:px-8 sm:py-8"
    >
      <div className="flex flex-col items-start gap-2 sm:col-span-2">
        <p className="font-display text-title font-medium tracking-tight">
          {endpoint.name}
        </p>
        <CallLine method={endpoint.method} path={endpoint.path} />
        <p className="text-fg-muted text-sm">{endpoint.about}</p>
        <p
          className={cn(
            "text-caption transition-colors duration-300",
            scene.saved ? "text-accent" : "text-fg-subtle",
          )}
        >
          {scene.saved ? "Changed just now" : "Changed on 3 June"}
        </p>
      </div>
      <ul className="flex flex-col">
        {endpoint.body!.fields!.map((field) => (
          <InputRow key={field.name} input={field} />
        ))}
        <li
          className={cn(
            "bg-add/10 rounded-control -mx-3 list-none px-3 transition duration-500",
            !scene.saved && "translate-y-2 opacity-0",
          )}
        >
          <ul>
            <InputRow
              input={{
                name: "guests",
                type: "integer",
                required: undefined,
                about: "Up to 12",
                example: undefined,
                options: undefined,
              }}
            />
          </ul>
        </li>
      </ul>
      <pre className="bg-raised rounded-control self-start p-4 font-mono text-xs leading-5 wrap-anywhere whitespace-pre-wrap max-sm:hidden">
        {curl.slice(0, start)}
        <span
          data-open={scene.saved || undefined}
          className="apis-line text-add"
        >
          <span>{'  "guests": 6,'}</span>
        </span>
        {curl.slice(start + 1)}
      </pre>
    </div>
  );
}
