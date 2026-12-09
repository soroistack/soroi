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
import { useT } from "~/features/i18n/use-t";
import { buttonVariants } from "~/ui/button-variants";
import { CopyButton } from "~/ui/CopyButton";

// What the project made and the first thing to do with each part.
export function LaunchResult({ outcome }: { outcome: LaunchOutcome }) {
  const t = useT();
  const { server, database, sharedDatabase, domain, storage, app } = outcome;
  return (
    <div className="flex flex-col gap-4">
      {server ? (
        <section className="bg-raised/40 border-line rounded-control flex flex-col gap-3 border p-4">
          <div className="flex items-center justify-between gap-3">
            <h3 className="text-fg flex items-center gap-2 text-sm font-medium">
              <Server className="text-ion size-4" />
              {t("projects.launchResult.server", { name: server.name })}
            </h3>
            <Link
              to="/servers/$serverId"
              params={{ serverId: server.id }}
              className={buttonVariants({ size: "sm", variant: "ghost" })}
            >
              {t("projects.launchResult.open")}
              <ArrowRight />
            </Link>
          </div>
          {server.ssh ? (
            <div className="bg-canvas/60 border-line rounded-control flex items-center justify-between gap-2 border px-3 py-2">
              <code className="text-fg truncate font-mono text-sm">
                {server.ssh}
              </code>
              <CopyButton
                value={server.ssh}
                label={t("projects.launchResult.sshCommand")}
              />
            </div>
          ) : (
            <p className="text-fg-muted text-sm">
              {t("projects.launchResult.theIpAddressShows")}
            </p>
          )}
        </section>
      ) : null}

      {sharedDatabase && app ? (
        <section className="bg-raised/40 border-line rounded-control flex flex-col gap-3 border p-4">
          <div className="flex items-center justify-between gap-3">
            <h3 className="text-fg flex items-center gap-2 text-sm font-medium">
              <Database className="text-ion size-4" />
              {t("projects.launchResult.databaseOnTheServer", {
                name: sharedDatabase.name,
              })}
            </h3>
            <Link
              to="/apps/$appId"
              params={{ appId: app.id }}
              search={{ tab: "database" }}
              className={buttonVariants({ size: "sm", variant: "ghost" })}
            >
              {t("projects.launchResult.open")}
              <ArrowRight />
            </Link>
          </div>
          <p className="text-fg-muted text-sm">
            {t("projects.launchResult.theAppAlreadyHas")}
          </p>
        </section>
      ) : null}

      {database ? (
        <section className="bg-raised/40 border-line rounded-control flex flex-col gap-3 border p-4">
          <div className="flex items-center justify-between gap-3">
            <h3 className="text-fg flex items-center gap-2 text-sm font-medium">
              <Database className="text-ion size-4" />
              {t("projects.launchResult.database", { name: database.name })}
            </h3>
          </div>
          {database.url ? (
            <div className="bg-canvas/60 border-line rounded-control flex items-center justify-between gap-2 border px-3 py-2">
              <code className="text-fg truncate font-mono text-sm">
                {database.url}
              </code>
              <CopyButton
                value={database.url}
                label={t("projects.launchResult.connectionLink")}
              />
            </div>
          ) : null}
          <p className="text-fg-muted text-[0.8125rem]">
            {t("projects.launchResult.itStartsInA")}
          </p>
        </section>
      ) : null}

      {domain ? (
        <section className="bg-raised/40 border-line rounded-control flex flex-col gap-3 border p-4">
          <div className="flex items-center justify-between gap-3">
            <h3 className="text-fg flex items-center gap-2 text-sm font-medium">
              <Globe className="text-ion size-4" />
              {t("projects.launchResult.domain", { name: domain.name })}
            </h3>
          </div>
          {domain.purchased ? (
            <p className="text-fg-muted text-[0.8125rem]">
              {t("projects.launchResult.soroiDeployRegisteredIn", {
                name: domain.name,
              })}
              {domain.emailVerification
                ? " Check your email to verify the domain within 15 days."
                : ""}
            </p>
          ) : (
            <p className="text-fg-muted text-[0.8125rem]">
              {t("projects.launchResult.setTheseNameserversWhere", {
                name: domain.name,
              })}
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
            {t("projects.launchResult.extraDiskMountedUnder", {
              name: storage.name,
            })}
          </h3>
        </section>
      ) : null}

      {app ? (
        <section className="bg-raised/40 border-line rounded-control flex flex-wrap items-center justify-between gap-3 border p-4">
          <div className="flex flex-col gap-0.5">
            <h3 className="text-fg flex items-center gap-2 text-sm font-medium">
              <Rocket className="text-ion size-4" />
              {t("projects.launchResult.app", { name: app.name })}
            </h3>
            <p className="text-fg-muted text-[0.8125rem]">
              {t("projects.launchResult.theFirstDeployStarts")}
            </p>
          </div>
          <Link
            to="/apps/$appId"
            params={{ appId: app.id }}
            search={app.deploymentId ? { deployment: app.deploymentId } : {}}
            className={buttonVariants({ size: "sm", variant: "secondary" })}
          >
            {app.deploymentId
              ? t("projects.launchResult.watchTheFirstDeploy")
              : t("projects.launchResult.openApp")}
            <ArrowRight />
          </Link>
        </section>
      ) : (
        <section className="border-line rounded-control flex flex-wrap items-center justify-between gap-3 border border-dashed p-4">
          <div className="flex flex-col gap-0.5">
            <h3 className="text-fg flex items-center gap-2 text-sm font-medium">
              <Rocket className="text-fg-subtle size-4" />
              {t("projects.launchResult.nextDeployYourApp")}
            </h3>
            <p className="text-fg-muted text-[0.8125rem]">
              {t("projects.launchResult.pushFromGithubOr")}
            </p>
          </div>
          <Link
            to="/apps/new"
            search={server ? { serverId: server.id } : {}}
            className={buttonVariants({ size: "sm", variant: "secondary" })}
          >
            {t("projects.launchResult.newApp")}
            <ArrowRight />
          </Link>
        </section>
      )}
    </div>
  );
}
