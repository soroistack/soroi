import type { AccessLevel } from "~/features/calendars/access";
import { AccessSelect } from "~/features/calendars/components/AccessSelect";
import { weekend } from "~/features/landing/demo-week";

const nothing = () => undefined;

export function SharingCard({
  jaan,
  liis,
}: {
  jaan: AccessLevel;
  liis: AccessLevel;
}) {
  return (
    <div inert className="rounded-panel bg-surface shadow-menu p-5 sm:p-6">
      <p className="font-display text-xl font-medium tracking-tight">
        {weekend.name}
      </p>
      <p className="pt-4 pb-1 text-sm font-medium">Who sees it</p>
      <ul className="flex flex-col">
        <li className="flex items-center gap-3 py-1.5">
          <span className="flex-1 truncate">Jaan Tamm</span>
          <span className="demo-access" data-on={jaan !== "none" || undefined}>
            <AccessSelect
              label="Access for Jaan Tamm"
              value={jaan}
              onChange={nothing}
            />
          </span>
        </li>
        <li className="flex items-center gap-3 py-1.5">
          <span className="flex-1 truncate">Liis Tamm</span>
          <span
            data-link="liis"
            data-exit="down"
            className="demo-access"
            data-on={liis !== "none" || undefined}
          >
            <AccessSelect
              label="Access for Liis Tamm"
              value={liis}
              onChange={nothing}
            />
          </span>
        </li>
      </ul>
    </div>
  );
}
