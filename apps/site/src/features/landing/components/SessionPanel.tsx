import type { CSSProperties } from "react";
import { brand } from "~/features/brand/brand";
import { readyApps } from "~/features/catalog/apps";

export function SessionPanel() {
  return (
    <div className="rounded-panel border-line bg-surface shadow-highlight flex flex-col border">
      <div className="border-line flex items-center gap-3 border-b px-5 py-4">
        <span className="bg-raised text-fg-muted grid size-9 place-items-center rounded-full text-sm font-medium">
          MT
        </span>
        <div className="min-w-0 flex-1">
          <p className="font-medium">Mari Tamm</p>
          <p className="text-fg-subtle text-sm">
            Workspace Lumi Studio, 4 people
          </p>
        </div>
      </div>
      <ul className="flex flex-col py-2">
        {readyApps.map((app) => (
          <li
            key={app.id}
            style={{ "--app": app.accent } as CSSProperties}
            className="flex items-center gap-3 px-5 py-2"
          >
            <img src={app.logo} alt="" className="size-5 rounded-md" />
            <span className="min-w-0 flex-1 truncate font-mono text-sm">
              {app.id}.{brand.domain}
            </span>
            <span className="text-fg-muted flex items-center gap-1.5 text-xs">
              <span className="bg-app size-1.5 rounded-full" />
              Signed in
            </span>
          </li>
        ))}
      </ul>
      <p className="border-line text-fg-subtle truncate border-t px-5 py-3 font-mono text-xs">
        session=… Domain=.{brand.domain} Secure HttpOnly
      </p>
    </div>
  );
}
