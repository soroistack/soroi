import { useRef, useState } from "react";
import { useFrames } from "@soroi/ui";
import { Hourglass, Server } from "lucide-react";
import { DEMO_SERVER } from "~/features/landing/demo-deploys";
import { ChoiceGroup } from "~/features/projects/components/ChoiceGroup";
import { OptionTile } from "~/features/servers/components/OptionTile";
import {
  STOCK_CHECK_MINUTES,
  STOCK_WAIT_STATUS_LABELS,
} from "~/features/servers/stock-wait";
import { Button } from "~/ui/Button";
import { StatusDot } from "~/ui/StatusDot";

const CITIES = [
  { value: "hel1", label: "Helsinki" },
  { value: "fsn1", label: "Falkenstein" },
  { value: "sin", label: "Singapore" },
] as const;

type City = (typeof CITIES)[number]["value"];

const SIZES: { cpus: number; memory: number; disk: number; soldOut: City[] }[] =
  [
    { cpus: 2, memory: 4, disk: 40, soldOut: [] },
    { cpus: 4, memory: 8, disk: 80, soldOut: ["hel1"] },
    { cpus: 8, memory: 16, disk: 160, soldOut: ["hel1", "sin"] },
  ];

const STEPS = [
  {
    ms: 3200,
    dot: "pending_approval",
    label: STOCK_WAIT_STATUS_LABELS.waiting,
  },
  { ms: 1800, dot: "starting", label: STOCK_WAIT_STATUS_LABELS.launching },
  { ms: 0, dot: "running", label: "Running" },
] as const;

const cityName = (city: City) =>
  CITIES.find((option) => option.value === city)?.label;

export function BuyDemo() {
  const stage = useRef<HTMLDivElement>(null);
  const [city, setCity] = useState<City>("hel1");
  const [size, setSize] = useState(1);
  const [order, setOrder] = useState({ number: 2, city, size });
  const film = useFrames({ frames: [...STEPS], still: 0, loop: false, stage });
  const step = STEPS[film.index] ?? STEPS[0];
  const soldOut = SIZES[size]?.soldOut.includes(city) ?? false;
  const ordered = SIZES[order.size];

  function launch() {
    setOrder({ number: order.number + 1, city, size });
    film.playFrom(soldOut ? 0 : 1);
  }

  return (
    <div ref={stage} className="flex flex-col gap-4">
      <ChoiceGroup
        label="Location"
        id="landing-city"
        choices={CITIES}
        value={city}
        onChange={setCity}
      />
      <div
        role="radiogroup"
        aria-label="Server size"
        className="flex flex-col gap-2"
      >
        {SIZES.map((option, index) => (
          <OptionTile
            key={option.cpus}
            selected={index === size}
            onSelect={() => setSize(index)}
            className="flex-row items-center justify-between gap-4"
          >
            <span>
              <span className="font-medium">{option.cpus} CPUs</span>
              <span className="text-fg-muted">
                , {option.memory} GB memory, {option.disk} GB disk
              </span>
            </span>
            <span
              className={
                option.soldOut.includes(city)
                  ? "text-flare shrink-0 text-sm"
                  : "text-ion shrink-0 text-sm"
              }
            >
              {option.soldOut.includes(city) ? "Sold out" : "In stock"}
            </span>
          </OptionTile>
        ))}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <p className="text-fg-muted min-w-52 flex-1 text-sm">
          {soldOut
            ? `Deploy checks every ${STOCK_CHECK_MINUTES} minutes and launches it when there is stock. You pay from then on.`
            : "It is ready in a few minutes. You see the price per month before you launch."}
        </p>
        <Button onClick={launch} disabled={film.playing && film.index > 0}>
          {soldOut ? "Queue launch" : "Launch server"}
        </Button>
      </div>
      <ul
        aria-live="polite"
        className="bg-raised/60 rounded-panel flex flex-col px-4 sm:px-6"
      >
        <li className="flex min-h-14 flex-wrap items-center gap-x-3 py-2">
          <Server aria-hidden className="text-fg-muted size-4" />
          <span className="font-medium">{DEMO_SERVER}</span>
          <span className="text-fg-muted text-sm">3 apps, Helsinki</span>
          <StatusDot status="running" className="ml-auto" />
        </li>
        <li className="border-line flex min-h-14 flex-wrap items-center gap-x-3 border-t py-2">
          {film.index === 0 ? (
            <Hourglass aria-hidden className="text-plasma size-4" />
          ) : (
            <Server aria-hidden className="text-fg-muted size-4" />
          )}
          <span className="font-medium">vosu-{order.number}</span>
          <span className="text-fg-muted text-sm">
            {ordered?.cpus} CPUs, {cityName(order.city)}
          </span>
          <StatusDot status={step.dot} label={step.label} className="ml-auto" />
        </li>
      </ul>
    </div>
  );
}
