import type { LaunchOutcome } from "~/features/projects/launch-outcome";
import { Link } from "@tanstack/react-router";
import {
  ArrowRight,
  Database,
  Globe,
  HardDrive,
  Rocket,
  Server,
} from "lucide-react";
import { buttonVariants } from "~/ui/button-variants";
import { CopyButton } from "~/ui/CopyButton";

// What the project made and the first thing to do with each part.
export function LaunchResult({ outcome }: { outcome: LaunchOutcome }) {
  const { server, database, sharedDatabase, domain, storage, app } = outcome;
  return (
    <div className="flex flex-col gap-4">
      {server ? (
        <section className="bg-raised/40 border-line rounded-control flex flex-col gap-3 border p-4">
          <div className="flex items-center justify-between gap-3">
            <h3 className="text-fg flex items-center gap-2 text-sm font-medium">
              <Server className="text-ion size-4" />
              Server {server.name}
            </h3>
            <Link
              to="/servers/$serverId"
              params={{ serverId: server.id }}
              className={buttonVariants({ size: "sm", variant: "ghost" })}
            >
              Open
              <ArrowRight />
            </Link>
          </div>
          {server.ssh ? (
            <div className="bg-canvas/60 border-line rounded-control flex items-center justify-between gap-2 border px-3 py-2">
              <code className="text-fg truncate font-mono text-sm">
                {server.ssh}
              </code>
              <CopyButton value={server.ssh} label="SSH command" />
            </div>
          ) : (
            <p className="text-fg-muted text-sm">
              The IP address shows on the server page in a moment.
            </p>
          )}
        </section>
      ) : null}

      {sharedDatabase && app ? (
        <section className="bg-raised/40 border-line rounded-control flex flex-col gap-3 border p-4">
          <div className="flex items-center justify-between gap-3">
            <h3 className="text-fg flex items-center gap-2 text-sm font-medium">
              <Database className="text-ion size-4" />
              Database {sharedDatabase.name} on the server
            </h3>
            <Link
              to="/apps/$appId"
              params={{ appId: app.id }}
              search={{ tab: "database" }}
              className={buttonVariants({ size: "sm", variant: "ghost" })}
            >
              Open
              <ArrowRight />
            </Link>
          </div>
          <p className="text-fg-muted text-sm">
            The app already has DATABASE_URL. The password shows once, on the
            app's Database tab.
          </p>
        </section>
      ) : null}

      {database ? (
        <section className="bg-raised/40 border-line rounded-control flex flex-col gap-3 border p-4">
          <div className="flex items-center justify-between gap-3">
            <h3 className="text-fg flex items-center gap-2 text-sm font-medium">
              <Database className="text-ion size-4" />
              Database {database.name}
            </h3>
            <Link
              to="/databases/$databaseId"
              params={{ databaseId: database.id }}
              className={buttonVariants({ size: "sm", variant: "ghost" })}
            >
              Get the password
              <ArrowRight />
            </Link>
          </div>
          {database.url ? (
            <div className="bg-canvas/60 border-line rounded-control flex items-center justify-between gap-2 border px-3 py-2">
              <code className="text-fg truncate font-mono text-sm">
                {database.url}
              </code>
              <CopyButton value={database.url} label="connection link" />
            </div>
          ) : null}
          <p className="text-fg-muted text-[0.8125rem]">
            It starts in a few minutes. The password shows once, on the database
            page. Connect from your server over the private network.
          </p>
        </section>
      ) : null}

      {domain ? (
        <section className="bg-raised/40 border-line rounded-control flex flex-col gap-3 border p-4">
          <div className="flex items-center justify-between gap-3">
            <h3 className="text-fg flex items-center gap-2 text-sm font-medium">
              <Globe className="text-ion size-4" />
              Domain {domain.name}
            </h3>
            <Link
              to="/domains/$zoneId"
              params={{ zoneId: domain.id }}
              className={buttonVariants({ size: "sm", variant: "ghost" })}
            >
              Open
              <ArrowRight />
            </Link>
          </div>
          {domain.purchased ? (
            <p className="text-fg-muted text-[0.8125rem]">
              Orbit registered {domain.name} in your name and pointed it at
              these nameservers. It can take a few hours to resolve everywhere.
              {domain.emailVerification
                ? " Check your email to verify the domain within 15 days."
                : ""}
            </p>
          ) : (
            <p className="text-fg-muted text-[0.8125rem]">
              Set these nameservers where you bought {domain.name}. The switch
              can take a few hours.
            </p>
          )}
          <ul className="flex flex-col gap-1.5">
            {domain.nameservers.map((nameserver) => (
              <li
                key={nameserver}
                className="bg-canvas/60 border-line rounded-control flex items-center justify-between gap-2 border px-3 py-1.5"
              >
                <code className="text-fg font-mono text-sm">{nameserver}</code>
                <CopyButton value={nameserver} label={nameserver} />
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {storage ? (
        <section className="bg-raised/40 border-line rounded-control flex items-center justify-between gap-3 border p-4">
          <h3 className="text-fg flex items-center gap-2 text-sm font-medium">
            <HardDrive className="text-ion size-4" />
            Extra disk {storage.name}, mounted under /mnt
          </h3>
          <Link
            to="/volumes/$volumeId"
            params={{ volumeId: storage.id }}
            className={buttonVariants({ size: "sm", variant: "ghost" })}
          >
            Open
            <ArrowRight />
          </Link>
        </section>
      ) : null}

      {app ? (
        <section className="bg-raised/40 border-line rounded-control flex flex-wrap items-center justify-between gap-3 border p-4">
          <div className="flex flex-col gap-0.5">
            <h3 className="text-fg flex items-center gap-2 text-sm font-medium">
              <Rocket className="text-ion size-4" />
              App {app.name}
            </h3>
            <p className="text-fg-muted text-[0.8125rem]">
              The first deploy starts when the server is ready. Every push
              deploys again.
            </p>
          </div>
          <Link
            to="/apps/$appId"
            params={{ appId: app.id }}
            search={app.deploymentId ? { deployment: app.deploymentId } : {}}
            className={buttonVariants({ size: "sm", variant: "secondary" })}
          >
            {app.deploymentId ? "Watch the first deploy" : "Open app"}
            <ArrowRight />
          </Link>
        </section>
      ) : (
        <section className="border-line rounded-control flex flex-wrap items-center justify-between gap-3 border border-dashed p-4">
          <div className="flex flex-col gap-0.5">
            <h3 className="text-fg flex items-center gap-2 text-sm font-medium">
              <Rocket className="text-fg-subtle size-4" />
              Next: deploy your app
            </h3>
            <p className="text-fg-muted text-[0.8125rem]">
              Push from GitHub or GitLab and Orbit builds and runs it on this
              server.
            </p>
          </div>
          <Link
            to="/apps/new"
            search={server ? { serverId: server.id } : {}}
            className={buttonVariants({ size: "sm", variant: "secondary" })}
          >
            New app
            <ArrowRight />
          </Link>
        </section>
      )}
    </div>
  );
}
