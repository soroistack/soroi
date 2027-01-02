import type { DemoAsk } from "~/features/landing/hero-script";
import { Check } from "lucide-react";

export function HeroPeople({
  chosen,
  arrived,
}: {
  chosen: DemoAsk;
  arrived: number;
}) {
  const { group, total, people, leftOut } = chosen;
  return (
    <div className="flex flex-col gap-3">
      <p className="text-fg-muted text-sm">
        {group === "Everybody" ? group : `Tagged ${group}`}, {total} people
      </p>
      <ul className="bg-surface rounded-panel shadow-menu flex flex-col py-2 text-sm">
        {people.map((address, index) => (
          <li
            key={address}
            data-thread-row
            className="flex items-center gap-3 py-2 pr-3 pl-5"
          >
            <span className="min-w-0 flex-1 truncate">{address}</span>
            <Check
              aria-label="Delivered"
              data-shown={index < arrived || undefined}
              className="news-state text-accent size-4 shrink-0"
            />
          </li>
        ))}
        <li className="text-fg-subtle flex flex-col py-2 pr-3 pl-5">
          <span className="truncate line-through">{leftOut.address}</span>
          <span>{leftOut.why}, gets nothing</span>
        </li>
      </ul>
    </div>
  );
}
