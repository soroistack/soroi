import type { AccessLevel } from "~/features/calendars/access";
import { AccessSelect } from "~/features/calendars/components/AccessSelect";
import { weekend } from "~/features/landing/demo-week";

export function SharingCard({
  access,
  onChange,
}: {
  access: Record<string, AccessLevel>;
  onChange: (name: string, level: AccessLevel) => void;
}) {
  return (
    <div className="rounded-panel bg-surface p-5 sm:p-6">
      <p className="font-display text-xl font-medium tracking-tight">
        {weekend.name}
      </p>
      <p className="pt-4 pb-1 text-sm font-medium">Who sees it</p>
      <ul className="flex flex-col">
        {Object.entries(access).map(([name, level]) => (
          <li key={name} className="flex items-center gap-3 py-1.5">
            <span className="flex-1 truncate">{name}</span>
            <AccessSelect
              label={`Access for ${name}`}
              value={level}
              onChange={(next) => onChange(name, next)}
            />
          </li>
        ))}
      </ul>
    </div>
  );
}
