import { ChevronRight } from "lucide-react";
import { GlassPanel } from "~/ui/GlassPanel";

const NEEDS = [
  {
    title: "A Dockerfile, or nothing",
    text: "Without a Dockerfile Dokkr detects Node, Bun, PHP, Python, Go and static sites. For Node and Bun it runs the build script, then the start script from package.json. It reads the Node version from .nvmrc or engines.",
  },
  {
    title: "Listen on PORT",
    text: "Read the PORT variable and listen on all interfaces (0.0.0.0), not on localhost.",
  },
  {
    title: "Answer the health check",
    text: "The health check path (default /) must answer with a 2xx or 3xx status. Traffic moves to a new version only then.",
  },
  {
    title: "Env vars, files, migrations",
    text: "Paste your .env under Environment. Set a persistent folder for files that must survive deploys. Put migrations in the release command.",
  },
  {
    title: "Not needed any more",
    text: "pm2, nginx, certbot and an SSH deploy workflow. Dokkr builds, runs, restarts and serves the app with HTTPS.",
  },
] as const;

export function AppRequirements() {
  return (
    <GlassPanel className="p-5 sm:p-6">
      <details open className="group">
        <summary className="text-fg flex cursor-pointer list-none items-center gap-2 text-sm font-medium [&::-webkit-details-marker]:hidden">
          <ChevronRight
            aria-hidden
            className="text-fg-subtle size-4 transition-transform duration-200 group-open:rotate-90"
          />
          What your app needs
        </summary>
        <dl className="mt-4 flex flex-col gap-3">
          {NEEDS.map((need) => (
            <div key={need.title} className="flex flex-col gap-0.5">
              <dt className="text-fg text-sm">{need.title}</dt>
              <dd className="text-fg-muted text-sm">{need.text}</dd>
            </div>
          ))}
        </dl>
      </details>
    </GlassPanel>
  );
}
