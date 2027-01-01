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
      "A copy leaves the server every night. It is locked for 30 days, and nobody can delete it.",
  },
  own: {
    size: "Postgres 17, from 2 CPUs",
    address: "10.0.0.4:5432",
    icon: ShieldCheck,
    safety:
      "Once a week Deploy restores a backup by itself and checks that the data is there.",
  },
};

const DAYS = 14;
const QUARTERS = 96;
const QUARTER_MS = 900_000;
const NOW = Date.UTC(2026, 11, 18, 16, 45);

const momentFormat = new Intl.DateTimeFormat("en-GB", {
  weekday: "long",
  day: "numeric",
  month: "long",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "UTC",
});

export function DatabaseDemo() {
  const [place, setPlace] = useState<Place>("shared");
  const [quartersAgo, setQuartersAgo] = useState(150);
  const [restored, setRestored] = useState<string>();
  const { size, address, icon: Icon, safety } = facts[place];
  const moment = momentFormat.format(NOW - quartersAgo * QUARTER_MS);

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
        <label className="flex flex-col gap-2 text-sm">
          Go back to any minute of the last {DAYS} days
          <input
            type="range"
            min={0}
            max={DAYS * QUARTERS}
            value={DAYS * QUARTERS - quartersAgo}
            aria-valuetext={moment}
            onChange={(event) =>
              setQuartersAgo(
                DAYS * QUARTERS - event.currentTarget.valueAsNumber,
              )
            }
            className="accent-ion h-9 w-full cursor-pointer"
          />
        </label>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="font-medium">{moment}</span>
          <Button onClick={() => setRestored(moment)}>Restore a copy</Button>
        </div>
      </div>
      <p aria-live="polite" className="text-fg-muted min-h-12 px-1 text-sm">
        {restored
          ? `The copy of ${restored} is ready. The live database still runs, so look at it before you switch.`
          : "A restore makes a copy next to the live database, so nothing gets lost."}
      </p>
    </div>
  );
}
