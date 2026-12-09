import type { NewAppState } from "~/features/apps/components/new-app-form";
import type { LaunchOutcome } from "~/features/projects/launch-outcome";
import { useCallback, useState } from "react";
import {
  useQuery,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { Database, Rocket } from "lucide-react";
import { PostgresChoice } from "~/features/app-databases/components/PostgresChoice";
import { APP_PORT_SUGGESTIONS } from "~/features/apps/apps";
import { AppRequirements } from "~/features/apps/components/AppRequirements";
import {
  NEW_SERVER,
  postgresPlanOf,
  toCreateAppInput,
  toProjectInput,
  validateNewApp,
} from "~/features/apps/components/new-app-form";
import { RepoPicker } from "~/features/apps/components/RepoPicker";
import { ServerChoice } from "~/features/apps/components/ServerChoice";
import { formatCents } from "~/features/billing/format-money";
import { useT } from "~/features/i18n/use-t";
import { PlanConfirmDialog } from "~/features/operations/components/PlanConfirmDialog";
import { usePlannedChange } from "~/features/operations/components/use-planned-change";
import { ChoiceGroup } from "~/features/projects/components/ChoiceGroup";
import { LaunchProgress } from "~/features/projects/components/LaunchProgress";
import { LaunchReview } from "~/features/projects/components/LaunchReview";
import { useNearestLocation } from "~/features/projects/components/use-nearest-location";
import { useTRPC } from "~/platform/trpc-client";
import { Autocomplete } from "~/ui/Autocomplete";
import { Button } from "~/ui/Button";
import { Field } from "~/ui/Field";
import { GlassPanel } from "~/ui/GlassPanel";
import { Input } from "~/ui/Input";
import { Switch } from "~/ui/Switch";
import { useFormat } from "~/features/i18n/use-t";

function createdApp(result: unknown) {
  if (typeof result !== "object" || result === null) return null;
  const record = result as Record<string, unknown>;
  const deployment = record.deployment as Record<string, unknown> | null;
  return typeof record.id === "string"
    ? {
        id: record.id,
        deploymentId:
          deployment && typeof deployment.deploymentId === "string"
            ? deployment.deploymentId
            : undefined,
      }
    : null;
}

// Defaults first: a repo, a server with room, port 3000. Review, then watch the first deploy.
export function NewApp({ initial }: { initial: NewAppState }) {
  const format = useFormat();
  const t = useT();
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const { data: stack } = useSuspenseQuery(trpc.apps.stack.queryOptions());
  // client-query: Hetzner prices may be unavailable. The loader prefetches them; without them
  // only "New small server" is off.
  const options = useQuery(trpc.projects.launchOptions.queryOptions());
  const [locationCode] = useNearestLocation();
  const [state, setState] = useState(initial);
  const [showErrors, setShowErrors] = useState(false);
  const [launchedPlanId, setLaunchedPlanId] = useState<string | null>(null);
  const set = (patch: Partial<NewAppState>) =>
    setState((previous) => ({ ...previous, ...patch }));
  const setGit = useCallback(
    (git: NewAppState["git"]) => setState((previous) => ({ ...previous, git })),
    [],
  );

  const openApp = useCallback(
    async (appId: string, deploymentId?: string) => {
      await queryClient.invalidateQueries({ queryKey: trpc.apps.pathKey() });
      await navigate({
        to: "/apps/$appId",
        params: { appId },
        search: deploymentId ? { deployment: deploymentId } : {},
      });
    },
    [navigate, queryClient, trpc],
  );

  const domainChange = usePlannedChange(trpc.apps, {});
  const create = usePlannedChange(trpc.apps, {
    onExecuted: async ({ result }) => {
      const app = createdApp(result);
      if (!app) return;
      const domain = state.domain.trim();
      if (domain) {
        await domainChange.start({
          operation: "app.add_domain",
          input: { appId: app.id, domain, dns: "dokkr" },
        });
      }
      await openApp(app.id, app.deploymentId);
    },
  });
  const project = usePlannedChange(trpc.projects, {
    onExecuted: async () => {
      await queryClient.invalidateQueries({ queryKey: trpc.servers.pathKey() });
    },
  });

  const location =
    options.data?.locations.find((entry) => entry.code === locationCode) ??
    options.data?.locations[0];
  const smallServer = location?.sizes.find(
    (entry) => entry.size === "small",
  )?.server;
  const newServer = state.server === NEW_SERVER;
  const chosenServer = stack.servers.find(
    (server) => server.id === state.server,
  );
  const errors = validateNewApp(state);
  const shown = showErrors ? errors : {};
  const valid = Object.keys(errors).length === 0;
  const databaseCents = location?.database?.monthlyCents ?? null;
  const postgresPlan = postgresPlanOf(state, databaseCents);
  const monthlyCents =
    (newServer ? (smallServer?.monthlyCents ?? 0) : 0) +
    postgresPlan.monthlyCents;

  async function review() {
    setShowErrors(true);
    if (!valid) return;
    if (newServer) {
      if (!location) return;
      await project.start({
        operation: "project.setup",
        input: toProjectInput(state, location.code),
      });
      return;
    }
    await create.start({
      operation: "app.create",
      input: toCreateAppInput(state),
    });
  }

  const onFinished = useCallback(
    (outcome: LaunchOutcome) => {
      if (outcome.app)
        void openApp(outcome.app.id, outcome.app.deploymentId ?? undefined);
    },
    [openApp],
  );

  if (launchedPlanId) {
    return (
      <GlassPanel brackets className="mx-auto w-full max-w-3xl p-5 sm:p-8">
        <LaunchProgress
          planId={launchedPlanId}
          name={state.name}
          onStartOver={() => {
            setLaunchedPlanId(null);
            project.close();
          }}
          onFinished={onFinished}
        />
      </GlassPanel>
    );
  }

  if (project.planned) {
    const planned = project.planned;
    return (
      <GlassPanel brackets className="mx-auto w-full max-w-3xl p-5 sm:p-8">
        <LaunchReview
          plan={planned}
          onBack={() => project.close()}
          onLaunch={() => {
            setLaunchedPlanId(planned.id);
            project.run().catch(() => undefined);
          }}
        />
      </GlassPanel>
    );
  }

  const steps = [
    state.source === "git"
      ? state.git.repo
        ? t("apps.newApp.buildRepo", {
            repo: state.git.repo,
            branch: state.git.branch || t("apps.newApp.branch"),
          })
        : t("apps.newApp.buildYourRepoFrom")
      : t("apps.newApp.runTheImagesYour"),
    newServer
      ? t("apps.newApp.launchASmallApp")
      : chosenServer
        ? t("apps.newApp.runOn", { server: chosenServer.name })
        : t("apps.newApp.runOnYours"),
    ...(postgresPlan.step ? [postgresPlan.step] : []),
    ...(state.domain.trim()
      ? [
          t("apps.newApp.serveOn", {
            url: `https://${state.domain.trim()}`,
          }),
        ]
      : []),
    state.source === "git"
      ? t("apps.newApp.deployNowAndAgain")
      : t("apps.newApp.waitForTheFirst"),
  ];

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
      <GlassPanel brackets className="flex flex-col gap-7 p-5 sm:p-6">
        <Field
          label={t("apps.newApp.appName")}
          hint={t("apps.newApp.lowercaseLettersDigitsAnd")}
          error={shown.name}
        >
          <Input
            mono
            autoFocus
            placeholder="combobulator"
            value={state.name}
            onChange={(event) => set({ name: event.target.value })}
          />
        </Field>

        <div className="flex flex-col gap-3">
          <span className="text-fg text-sm font-medium">
            {t("apps.newApp.source")}
          </span>
          <ChoiceGroup
            id="new-app-source"
            label={t("apps.newApp.source")}
            value={state.source}
            onChange={(source) => set({ source })}
            choices={[
              { value: "git", label: t("apps.newApp.githubOrGitlabRepo") },
              { value: "image", label: t("apps.newApp.imageFromMyCi") },
            ]}
          />
          {state.source === "git" ? (
            <RepoPicker
              value={state.git}
              onChange={setGit}
              error={shown.repo}
            />
          ) : (
            <Field
              label={t("apps.newApp.firstImageOptional")}
              hint={t("apps.newApp.yourCiSendsLater")}
              error={shown.image}
            >
              <Input
                mono
                placeholder={t("apps.newApp.ghcrIoAcmeWeb")}
                value={state.image}
                onChange={(event) => set({ image: event.target.value })}
              />
            </Field>
          )}
        </div>

        <div className="flex flex-col gap-3">
          <span className="text-fg text-sm font-medium">
            {t("apps.newApp.server")}
          </span>
          <ServerChoice
            stack={stack}
            value={state.server}
            onChange={(server) => set({ server })}
            newServerCents={smallServer?.monthlyCents ?? null}
            newServerDisabled={
              state.source === "image"
                ? "A new server starts from a repo. Pick one of yours for CI images."
                : undefined
            }
          />
          {shown.server ? (
            <p className="text-danger text-[0.8125rem]">{shown.server}</p>
          ) : null}
        </div>

        <Field
          label={t("apps.newApp.port")}
          hint={t("apps.newApp.thePortYourApp")}
          error={shown.port}
        >
          <Autocomplete
            mono
            inputMode="numeric"
            className="max-w-48"
            suggestions={APP_PORT_SUGGESTIONS}
            value={state.port}
            onValueChange={(port) => set({ port })}
          />
        </Field>

        <Field
          label={t("apps.newApp.domainOptional")}
          hint={
            newServer
              ? "A domain you own, e.g. example.com. Soroi Deploy hosts its DNS and serves the app on it and www."
              : "e.g. shop.example.com. Soroi Deploy points it at the server when it hosts the zone, or shows the records to set."
          }
          error={shown.domain}
        >
          <Input
            mono
            placeholder={newServer ? "example.com" : "shop.example.com"}
            value={state.domain}
            onChange={(event) => set({ domain: event.target.value })}
          />
        </Field>

        <div className="border-line flex flex-col gap-3 border-t pt-5">
          <div className="flex items-start gap-3">
            <Switch
              checked={state.postgres}
              onCheckedChange={(postgres) => set({ postgres })}
              aria-label={t("apps.newApp.needsPostgres")}
              className="mt-0.5"
            />
            <div className="flex min-w-0 flex-1 flex-col gap-1">
              <span className="text-fg flex items-center gap-2 text-sm font-medium">
                <Database aria-hidden className="text-fg-subtle size-4" />
                {t("apps.newApp.needsPostgres")}
              </span>
              <span className="text-fg-muted text-[0.8125rem]">
                {t("apps.newApp.soroiDeploySetsDatabase")}
              </span>
            </div>
          </div>
          {state.postgres ? (
            <div className="pl-13">
              <PostgresChoice
                id="new-app-postgres"
                value={state.postgresKind}
                onChange={(postgresKind) => set({ postgresKind })}
                dedicatedCents={databaseCents}
                dedicatedNote={
                  newServer
                    ? undefined
                    : "A dedicated database comes with a new server. For one on its own, create it in Databases and set DATABASE_URL in the app's Environment tab."
                }
              />
              {shown.postgres ? (
                <p className="text-danger mt-2 text-[0.8125rem]">
                  {shown.postgres}
                </p>
              ) : null}
            </div>
          ) : null}
        </div>
      </GlassPanel>

      <div className="flex flex-col gap-4 lg:sticky lg:top-20">
        <GlassPanel className="flex flex-col gap-5 p-5 sm:p-6">
          <div className="flex flex-col gap-1">
            <span className="text-fg-muted text-sm">
              {t("apps.newApp.perMonth")}
            </span>
            <span className="font-display text-fg text-[2.25rem] leading-none tracking-tight">
              {monthlyCents === 0 ? "Free" : format.money(monthlyCents)}
            </span>
            <span className="text-fg-subtle text-xs">
              {monthlyCents > 0
                ? t("apps.newApp.exclVatBilledBy")
                : t("apps.newApp.appsShareTheServer")}
            </span>
          </div>
          <ol className="flex flex-col gap-2.5">
            {steps.map((step, index) => (
              <li key={step} className="flex gap-3 text-sm">
                <span className="text-fg-subtle w-4 shrink-0 font-mono text-xs leading-5">
                  {index + 1}
                </span>
                <span className="text-fg-muted">{step}</span>
              </li>
            ))}
          </ol>
          <Button
            variant="primary"
            size="lg"
            loading={create.planning || project.planning || create.running}
            onClick={() => void review()}
          >
            <Rocket />
            {newServer ? t("apps.newApp.reviewPlan") : t("apps.newApp.createApp")}
          </Button>
          <p className="text-fg-subtle text-[0.8125rem]">
            {newServer
              ? t("apps.newApp.nothingHappensUntilYou")
              : t("apps.newApp.theFirstDeployStarts")}
          </p>
        </GlassPanel>
        <AppRequirements />
      </div>
      <PlanConfirmDialog
        change={create}
        confirmLabel={t("apps.newApp.createApp")}
      />
      <PlanConfirmDialog
        change={domainChange}
        confirmLabel={t("apps.newApp.addDomain")}
      />
    </div>
  );
}
