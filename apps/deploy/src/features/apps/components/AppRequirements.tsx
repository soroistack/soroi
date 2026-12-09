import { ChevronRight } from "lucide-react";
import { GlassPanel } from "~/ui/GlassPanel";

const NEEDS = [
  {
    title: "Build",
    text: "A Dockerfile, or a package.json with build and start scripts. Soroi Deploy also detects PHP, Python, Go and static sites.",
  },
  {
    title: "Port",
    text: "Set the port your app listens on, and listen on all interfaces (0.0.0.0), not localhost. Apps that read PORT work with any value.",
  },
  {
    title: "Files",
    text: "Each deploy replaces the container. Keep uploads and SQLite files in a persistent folder, set in the app's settings. For uploads that must survive losing the server, attach a bucket.",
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
