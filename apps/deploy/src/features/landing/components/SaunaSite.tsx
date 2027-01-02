import { SiteWindow } from "~/features/landing/components/SiteWindow";

const hours = [
  { time: "17:00", free: false },
  { time: "19:00", free: true },
  { time: "21:00", free: true },
];

export function SaunaSite() {
  return (
    <SiteWindow domain="saun.tammevosu.ee" className="farm-sauna">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3 px-5 pt-4 pb-5 sm:px-7">
        <span className="mr-auto text-xl font-semibold">Smoke sauna</span>
        <ul className="flex gap-2">
          {hours.map(({ time, free }) => (
            <li
              key={time}
              data-free={free || undefined}
              className="sauna-hour rounded-full px-3.5 py-1.5 text-sm tabular-nums"
            >
              {time}
            </li>
          ))}
        </ul>
      </div>
    </SiteWindow>
  );
}
