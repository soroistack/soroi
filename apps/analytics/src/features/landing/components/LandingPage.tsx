import type { ReactNode } from "react";
import type { ChartMode } from "~/features/stats/stats";
import { landingRows } from "~/features/landing/landing-data";
import {
  CompareChart,
  seriesColor,
} from "~/features/stats/components/CompareChart";
import { OverviewTable } from "~/features/stats/components/OverviewTable";
import {
  dayKeys,
  sortRows,
  totalsOf,
  TREND_DAYS,
} from "~/features/stats/stats";
import { buttonClasses } from "~/ui/button-classes";
import { CodeBlock } from "~/ui/CodeBlock";
import { Icon } from "~/ui/Icon";
import { Link } from "~/ui/Link";
import { useNow } from "~/ui/now-context";

const byName = [...landingRows].sort((a, b) => a.name.localeCompare(b.name));
const colors = new Map(byName.map((row, i) => [row.id, seriesColor(i)]));
const colorOf = (id: string) => colors.get(id) ?? seriesColor(0);
const rows = sortRows(landingRows, "visitors");

function Point({
  icon,
  title,
  children,
}: {
  icon: "chart" | "check" | "target";
  title: string;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-2">
      <span className="rounded-control border-accent/30 bg-accent/10 text-accent grid size-9 place-items-center border">
        <Icon name={icon} className="size-4" />
      </span>
      <h3 className="font-medium">{title}</h3>
      <p className="text-fg-muted text-sm leading-6">{children}</p>
    </div>
  );
}

export function LandingPage({
  chart,
  signupAllowed,
  baseUrl,
}: {
  chart: ChartMode;
  signupAllowed: boolean;
  baseUrl: string;
}) {
  const now = useNow();
  const days = dayKeys(new Date(now), TREND_DAYS);
  return (
    <div className="flex flex-col gap-20 pb-10 sm:gap-28">
      <section className="flex flex-col gap-10 pt-4 sm:pt-12">
        <div className="flex max-w-3xl flex-col gap-6">
          <h1 className="font-display text-4xl leading-tight font-medium tracking-tight sm:text-6xl">
            All your apps at a glance
          </h1>
          <p className="text-fg-muted max-w-2xl text-lg leading-8">
            Simple website analytics for people who run many apps. One screen
            shows every app side by side, so you see what grew and what dropped
            in five seconds. No cookies, so no consent banner.
          </p>
          <div className="flex flex-wrap gap-3">
            <Link
              href={signupAllowed ? "/signup" : "/login"}
              className={buttonClasses("primary", "lg")}
            >
              {signupAllowed ? "Start for free" : "Log in"}
              <Icon name="arrow" className="size-4" />
            </Link>
            <a href="#how" className={buttonClasses("secondary", "lg")}>
              How it works
            </a>
          </div>
        </div>
        <div className="flex flex-col gap-4">
          <CompareChart
            rows={rows}
            days={days}
            mode={chart}
            colorOf={colorOf}
            modeHref={(mode) => (mode === "growth" ? "/?chart=growth" : "/")}
          />
          <OverviewTable
            rows={rows}
            totals={totalsOf(rows)}
            colorOf={colorOf}
            linked={false}
          />
          <p className="text-fg-subtle text-center text-xs">
            Sample apps. Hover a name in the chart to follow one line.
          </p>
        </div>
      </section>

      <section className="grid gap-10 sm:grid-cols-3">
        <Point icon="chart" title="Every app in one view">
          Visitors today and this week, the change against last week and a
          14-day trend for each app. Big jumps and drops stand out. Compare all
          apps on one chart, by visitors or by growth.
        </Point>
        <Point icon="check" title="No cookie banner">
          No cookies, no local storage, no fingerprinting. IP addresses are
          never stored. A visitor id is a hash with a salt that changes every
          day, so nobody can be followed across days or sites.
        </Point>
        <Point icon="target" title="Claude sets it up">
          Connect Claude Code over MCP and say “add Glance to this app”. It
          links the app and puts the script tag in your layout. Ask it what
          happened to your traffic, too.
        </Point>
      </section>

      <section id="how" className="flex scroll-mt-24 flex-col gap-8">
        <h2 className="font-display text-title font-medium tracking-tight">
          How it works
        </h2>
        <ol className="grid gap-8 lg:grid-cols-3">
          <li className="flex flex-col gap-3">
            <p className="text-sm font-medium">
              <span className="text-accent font-mono">1</span> Add an app
            </p>
            <p className="text-fg-muted text-sm">
              Give it a name and a domain. Tag it to group clients or side
              projects.
            </p>
          </li>
          <li className="flex flex-col gap-3">
            <p className="text-sm font-medium">
              <span className="text-accent font-mono">2</span> Put one tag in
              the head
            </p>
            <CodeBlock
              code={`<script defer data-site="…" src="${baseUrl}/script.js"></script>`}
            />
            <p className="text-fg-subtle text-xs">
              Under 1 KB. Page changes in single-page apps count by themselves.
            </p>
          </li>
          <li className="flex flex-col gap-3">
            <p className="text-sm font-medium">
              <span className="text-accent font-mono">3</span> Or let Claude do
              both
            </p>
            <CodeBlock
              code={`claude mcp add --transport http glance ${baseUrl}/mcp --header "Authorization: Bearer glc_…"`}
            />
            <p className="text-fg-subtle text-xs">
              Make the token in Settings after you log in.
            </p>
          </li>
        </ol>
      </section>

      <footer className="border-line text-fg-subtle flex flex-wrap justify-between gap-3 border-t pt-6 text-sm">
        <span>Glance. Cookieless analytics, hosted in the EU.</span>
        <Link href="/login" className="hover:text-fg">
          Log in
        </Link>
      </footer>
    </div>
  );
}
