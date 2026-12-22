import type { SuiteAppId } from "@soroi/suite";
import { appLogos, suiteApp } from "@soroi/suite";
import { appUrl } from "@soroi/suite/urls";
import { ArrowUpRight } from "lucide-react";
import { SOROI_DOMAIN } from "~/platform/suite-domain";

export function ImportRow({
  app,
  path,
  data,
  from,
}: {
  app: SuiteAppId;
  path: string;
  data: string;
  from: string;
}) {
  return (
    <li>
      <a
        href={appUrl(app, SOROI_DOMAIN, path)}
        className="group rounded-panel hover:bg-raised/70 -mx-3 flex items-center gap-4 px-3 py-3.5 transition-colors"
      >
        <img
          src={appLogos[app]}
          alt=""
          className="size-10 shrink-0 rounded-xl"
        />
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="font-medium">{data}</span>
          <span className="text-fg-muted text-sm">{from}</span>
        </span>
        <span className="text-fg-subtle group-hover:text-fg flex shrink-0 items-center gap-1.5 text-sm transition-colors">
          {suiteApp(app).name}
          <ArrowUpRight className="size-4" />
        </span>
      </a>
    </li>
  );
}
