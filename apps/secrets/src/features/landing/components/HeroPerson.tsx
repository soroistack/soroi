import type { HeroScene } from "~/features/landing/hero-script";
import { Avatar, Button, cn } from "@soroi/ui";
import { ShieldOff } from "lucide-react";
import { HeroToast } from "~/features/landing/components/HeroToast";
import {
  joinedAt,
  mari,
  peeter,
  projects,
  revokedAt,
  seenItems,
} from "~/features/landing/demo-team";
import { Badge } from "~/ui/Badge";
import { formatTime } from "~/ui/format-time";

const HEADING = "font-display text-base font-medium tracking-tight";

const LOG = [
  { text: "copied an item in Booking site", at: "2 d ago" },
  { text: "revealed an item in Booking site", at: "5 d ago" },
];

// The page of a person who leaves: their projects, their activity and the button that ends it all.
export function HeroPerson({ scene }: { scene: HeroScene }) {
  return (
    <div
      id="hub"
      data-sheet="hub"
      className="bg-surface rounded-panel shadow-menu relative flex flex-col gap-6 p-5 sm:p-7"
    >
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-4">
        <div className="flex flex-col gap-1">
          <p className="font-display text-title font-medium tracking-tight">
            {peeter.name}
          </p>
          <p className="text-fg-muted text-sm">
            Member since {formatTime(joinedAt)}
          </p>
        </div>
        <div className="relative flex h-16 w-full items-start sm:ml-auto sm:w-64 sm:justify-end">
          <Button
            variant="danger"
            loading={scene.button === "busy"}
            className={cn(
              "secrets-revoke",
              scene.button === "gone" && "invisible opacity-0",
              scene.button === "armed" && "scale-97",
            )}
          >
            {scene.button === "rest" ? (
              <>
                <ShieldOff />
                Revoke all access
              </>
            ) : (
              `Click again to revoke ${peeter.name}`
            )}
          </Button>
          <HeroToast shown={scene.toast} />
        </div>
      </div>
      <section className="flex flex-col gap-1">
        <h3 className={HEADING}>Projects</h3>
        <ul className="flex flex-col">
          {projects.map((project) => (
            <li
              key={project.id}
              className="flex items-center gap-3 py-2.5 text-sm"
            >
              <span className="min-w-0 flex-1 truncate font-medium">
                {project.name}
              </span>
              <span className="text-fg-subtle text-caption max-sm:hidden">
                {formatTime(project.grantedAt)}
                {scene.revoked ? ` to ${formatTime(revokedAt)}` : ""}
              </span>
              <span className="relative inline-flex">
                {seenItems
                  .filter((item) => item.project === project)
                  .map((item) => (
                    <span
                      key={item.id}
                      data-link={item.id}
                      className="absolute top-0 right-0 h-3/5"
                    />
                  ))}
                {scene.revoked ? (
                  <Badge key="ended" className="secrets-arrive">
                    Ended
                  </Badge>
                ) : (
                  <Badge tone="accent">
                    {project.canEdit ? "Can edit" : "Can read"}
                  </Badge>
                )}
              </span>
            </li>
          ))}
        </ul>
      </section>
      <section className="flex flex-col gap-1 max-sm:hidden">
        <h3 className={HEADING}>Activity</h3>
        <ol className="flex min-h-30 flex-col text-sm">
          <li className="secrets-log" data-here={scene.revoked || undefined}>
            <div className="flex min-h-0 items-center gap-3 overflow-hidden">
              <Avatar {...mari} />
              <p className="min-w-0 flex-1 truncate py-2.5">
                <span className="font-medium">{mari.name}</span> revoked all
                access of {peeter.name}
              </p>
              <span className="text-fg-subtle text-caption">just now</span>
            </div>
          </li>
          {LOG.map((entry) => (
            <li key={entry.text} className="flex items-center gap-3">
              <Avatar {...peeter} />
              <p className="min-w-0 flex-1 truncate py-2.5">
                <span className="font-medium">{peeter.name}</span>{" "}
                <span className="text-fg-muted">{entry.text}</span>
              </p>
              <span className="text-fg-subtle text-caption">{entry.at}</span>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
