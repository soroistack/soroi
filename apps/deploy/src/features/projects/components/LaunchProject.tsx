import type { LaunchFormState } from "~/features/projects/components/launch-form";
import { useCallback, useState } from "react";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { useDomainPayment } from "~/features/domains/components/use-domain-payment";
import { usePlannedChange } from "~/features/operations/components/use-planned-change";
import {
  INITIAL_LAUNCH_FORM,
  launchPriceLines,
  toSetupInput,
  validateLaunchForm,
} from "~/features/projects/components/launch-form";
import { LaunchForm } from "~/features/projects/components/LaunchForm";
import { LaunchProgress } from "~/features/projects/components/LaunchProgress";
import { LaunchReview } from "~/features/projects/components/LaunchReview";
import { LaunchSummary } from "~/features/projects/components/LaunchSummary";
import { useNearestLocation } from "~/features/projects/components/use-nearest-location";
import { useTRPC } from "~/platform/trpc-client";
import { GlassPanel } from "~/ui/GlassPanel";

// "Set up a project": pick, review one plan, approve once, watch it happen.
export function LaunchProject({
  initial = INITIAL_LAUNCH_FORM,
}: {
  initial?: LaunchFormState;
}) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const { data: options } = useSuspenseQuery(
    trpc.projects.launchOptions.queryOptions(),
  );
  const { data: sshKeys } = useSuspenseQuery(trpc.sshKeys.list.queryOptions());
  const [locationCode, setLocation] = useNearestLocation();
  const [state, setState] = useState<LaunchFormState>(initial);
  const setApp = useCallback(
    (app: LaunchFormState["app"]) =>
      setState((previous) => ({ ...previous, app })),
    [],
  );
  const [showErrors, setShowErrors] = useState(false);
  const [launchedPlanId, setLaunchedPlanId] = useState<string | null>(null);
  const pay = useDomainPayment();
  const change = usePlannedChange(trpc.projects, {
    onExecuted: async () => {
      await queryClient.invalidateQueries({
        queryKey: trpc.home.setup.queryKey(),
      });
      await queryClient.invalidateQueries({
        queryKey: trpc.servers.list.queryKey(),
      });
      await queryClient.invalidateQueries({
        queryKey: trpc.domains.pathKey(),
      });
    },
  });

  const location =
    options.locations.find((entry) => entry.code === locationCode) ??
    options.locations[0];
  if (!location) return null;
  const price = launchPriceLines(state, location);
  const errors = validateLaunchForm(state);
  const valid = Object.keys(errors).length === 0;

  async function review() {
    setShowErrors(true);
    if (!valid || !location) return;
    await change.start({
      operation: "project.setup",
      input: toSetupInput(state, location.code),
    });
  }

  async function launch() {
    const plan = change.planned;
    if (!plan) return;
    // A bought domain is paid first, with 3-D Secure if the bank asks. A declined card stays here.
    try {
      await pay(plan);
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "The payment did not go through.",
      );
      return;
    }
    setLaunchedPlanId(plan.id);
    // A failure shows in the progress view and in a toast.
    change.run().catch(() => undefined);
  }

  function startOver() {
    setLaunchedPlanId(null);
    setShowErrors(false);
    setState(INITIAL_LAUNCH_FORM);
    change.close();
  }

  if (launchedPlanId) {
    return (
      <GlassPanel brackets className="mx-auto w-full max-w-3xl p-5 sm:p-8">
        <LaunchProgress
          planId={launchedPlanId}
          name={state.name}
          onStartOver={startOver}
        />
      </GlassPanel>
    );
  }

  if (change.planned) {
    return (
      <GlassPanel brackets className="mx-auto w-full max-w-3xl p-5 sm:p-8">
        <LaunchReview
          plan={change.planned}
          onBack={() => change.close()}
          onLaunch={() => void launch()}
        />
      </GlassPanel>
    );
  }

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
      <GlassPanel brackets className="p-5 sm:p-6">
        <LaunchForm
          state={state}
          onChange={setState}
          errors={showErrors ? errors : {}}
          options={options}
          location={location}
          onLocationChange={setLocation}
          hasSshKey={sshKeys.length > 0}
          onAppChange={setApp}
        />
      </GlassPanel>
      <GlassPanel className="p-5 sm:p-6 lg:sticky lg:top-20">
        <LaunchSummary
          price={price}
          onReview={() => void review()}
          reviewing={change.planning}
          disabled={!price.available || sshKeys.length === 0}
        />
      </GlassPanel>
    </div>
  );
}
