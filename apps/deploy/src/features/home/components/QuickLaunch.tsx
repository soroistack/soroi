import { useQuery } from "@tanstack/react-query";
import { motion } from "motion/react";
import { DatabaseCard } from "~/features/home/components/DatabaseCard";
import { DomainCard } from "~/features/home/components/DomainCard";
import { RecentDeploys } from "~/features/home/components/RecentDeploys";
import { ServerCard } from "~/features/home/components/ServerCard";
import { StorageCard } from "~/features/home/components/StorageCard";
import { useNearestLocation } from "~/features/projects/components/use-nearest-location";
import { useTRPC } from "~/platform/trpc-client";
import { Alert } from "~/ui/Alert";
import { listContainer } from "~/ui/motion-presets";
import { Select } from "~/ui/Select";

// Four one-step cards with defaults and the price shown before the click, then recent deploys.
export function QuickLaunch() {
  const trpc = useTRPC();
  // client-query: Hetzner prices may be unavailable. The loader prefetches them; without them
  // the cards make way for a notice instead of an error page.
  const options = useQuery(trpc.projects.launchOptions.queryOptions());
  const [locationCode, setLocation] = useNearestLocation();

  const data = options.data;
  const location =
    data?.locations.find((entry) => entry.code === locationCode) ??
    data?.locations[0];
  if (!data || !location) {
    return (
      <>
        {options.isError ? (
          <Alert>
            Prices are unavailable right now, so quick launch is paused. Try
            again in a minute.
          </Alert>
        ) : null}
        <RecentDeploys />
      </>
    );
  }

  return (
    <>
      <section
        aria-labelledby="quick-launch-heading"
        className="flex flex-col gap-4"
      >
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="flex flex-col gap-1">
            <h2
              id="quick-launch-heading"
              className="font-display text-fg text-lg font-medium tracking-tight"
            >
              Quick launch
            </h2>
            <p className="text-fg-muted text-sm">
              One step each. Prices are per month and exclude VAT.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <label
              htmlFor="quick-launch-location"
              className="text-fg-muted text-sm"
            >
              Location
            </label>
            <Select
              id="quick-launch-location"
              className="w-56"
              value={location.code}
              onValueChange={setLocation}
              items={data.locations.map((entry) => ({
                value: entry.code,
                label: `${entry.city}, ${entry.country}`,
                detail: entry.code,
              }))}
            />
          </div>
        </div>
        <motion.div
          variants={listContainer}
          initial="hidden"
          animate="visible"
          className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"
        >
          <ServerCard location={location} image={data.image} />
          <DatabaseCard location={location} />
          <DomainCard />
          <StorageCard options={data} />
        </motion.div>
      </section>
      <RecentDeploys />
    </>
  );
}
