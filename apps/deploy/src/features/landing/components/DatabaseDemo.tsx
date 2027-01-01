import { useState } from "react";
import { Database, Lock, ShieldCheck } from "lucide-react";
import { ChoiceGroup } from "~/features/projects/components/ChoiceGroup";
import { Button } from "~/ui/Button";

const PLACES = [
  { value: "shared", label: "On your server" },
  { value: "own", label: "On its own machine" },
] as const;

type Place = (typeof PLACES)[number]["value"];

const facts = {
  shared: {
    size: "Shared Postgres, free",
    address: "postgres:5432",
    icon: Lock,
    safety:
      "An encrypted copy leaves the server every night. It is locked for 30 days, and nobody can delete it.",
  },
  own: {
    size: "Postgres 17, from 2 CPUs",
    address: "10.0.0.4:5432",
    icon: ShieldCheck,
    safety:
      "An encrypted copy every night, locked for 30 days. Once a week Deploy restores the newest one by itself and reads every table.",
  },
};

const NIGHTS = 30;
const DAY_MS = 86_400_000;
const LAST_NIGHT = Date.UTC(2026, 11, 18, 1);

const nightFormat = new Intl.DateTimeFormat("en-GB", {
  weekday: "long",
  day: "numeric",
  month: "long",
  timeZone: "UTC",
});

export function DatabaseDemo() {
  const [place, setPlace] = useState<Place>("own");
  const [nightsAgo, setNightsAgo] = useState(4);
  const [restored, setRestored] = useState<string>();
  const { size, address, icon: Icon, safety } = facts[place];
  const night = nightFormat.format(LAST_NIGHT - nightsAgo * DAY_MS);

  return (
    <div className="flex flex-col gap-4">
      <ChoiceGroup
        label="Where the database runs"
        id="landing-database"
        choices={PLACES}
        value={place}
        onChange={setPlace}
      />
      <div className="bg-raised/60 rounded-panel flex flex-col gap-6 p-4 sm:p-6">
        <div className="flex flex-col gap-3">
          <p className="flex items-center gap-2">
            <Database aria-hidden className="text-flare size-4" />
            <span className="font-medium">pood</span>
            <span className="text-fg-muted ml-auto text-sm">{size}</span>
          </p>
          <p className="bg-canvas rounded-control text-fg-muted truncate px-3 py-2 font-mono text-xs">
            DATABASE_URL=postgres://pood:••••••@{address}/pood
          </p>
          <p className="text-fg-muted flex min-h-10 gap-2 text-sm">
            <Icon aria-hidden className="mt-0.5 size-4 shrink-0" />
            {safety}
          </p>
        </div>
        {place === "own" && (
          <>
            <label className="flex flex-col gap-2 text-sm">
              Pick a night from the last {NIGHTS}
              <input
                type="range"
                min={1 - NIGHTS}
                max={0}
                value={-nightsAgo}
                aria-valuetext={night}
                onChange={(event) =>
                  setNightsAgo(-event.currentTarget.valueAsNumber)
                }
                className="accent-ion h-9 w-full cursor-pointer"
              />
            </label>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="font-medium">{night}</span>
              <Button onClick={() => setRestored(night)}>Restore a copy</Button>
            </div>
          </>
        )}
      </div>
      {place === "own" && (
        <p aria-live="polite" className="text-fg-muted min-h-12 px-1 text-sm">
          {restored
            ? `The copy of ${restored} is ready. The live database still runs, so look at it before you switch.`
            : "A restore starts a new database next to the live one, so nothing gets overwritten."}
        </p>
      )}
    </div>
  );
}
