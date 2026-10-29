import type { LocationCode } from "~/features/locations/locations";
import { useState } from "react";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import { LOCATION_CODES } from "~/features/locations/locations";
import { ImagePicker } from "~/features/servers/components/ImagePicker";
import { LaunchSummary } from "~/features/servers/components/LaunchSummary";
import { LocationPicker } from "~/features/servers/components/LocationPicker";
import { NetworkOptions } from "~/features/servers/components/NetworkOptions";
import { PlanConfirmDialog } from "~/features/servers/components/PlanConfirmDialog";
import { ServerTypePicker } from "~/features/servers/components/ServerTypePicker";
import { SshKeyPicker } from "~/features/servers/components/SshKeyPicker";
import { useServerPlan } from "~/features/servers/components/use-server-plan";
import { WizardStep } from "~/features/servers/components/WizardStep";
import { serverNameSchema } from "~/features/servers/servers";
import { useTRPC } from "~/platform/trpc-client";
import { Field } from "~/ui/Field";
import { Input } from "~/ui/Input";
import { PageHeader } from "~/ui/PageHeader";

const HOURS_PER_MONTH = 730;

function isLocationCode(code: string): code is LocationCode {
  return LOCATION_CODES.some((entry) => entry === code);
}

export function LaunchServerWizard() {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const { data: options } = useSuspenseQuery(
    trpc.servers.createOptions.queryOptions(),
  );
  const { data: sshKeys } = useSuspenseQuery(trpc.sshKeys.list.queryOptions());

  // Cheapest first, so the default is the smallest server that location sells.
  const orderableIn = (location: string) => {
    const priceIn = (type: (typeof options.serverTypes)[number]) =>
      type.prices.find((entry) => entry.location === location)?.monthlyCents ??
      Number.POSITIVE_INFINITY;
    return options.serverTypes
      .filter(
        (type) => type.locked === null && type.availableIn.includes(location),
      )
      .sort((a, b) => priceIn(a) - priceIn(b));
  };
  const firstLocation =
    options.locations.find((location) => location.code === "fsn1") ??
    options.locations.find((location) => location.availableTypes > 0);

  const [location, setLocation] = useState(firstLocation?.code ?? "");
  const [serverType, setServerType] = useState<string | null>(
    orderableIn(firstLocation?.code ?? "")[0]?.name ?? null,
  );
  const [image, setImage] = useState<string | null>(
    options.images
      .flatMap((group) => group.versions)
      .find((version) => version.name.startsWith("ubuntu"))?.name ?? null,
  );
  const [sshKeyIds, setSshKeyIds] = useState<string[]>(
    sshKeys.slice(0, 1).map((key) => key.id),
  );
  const [network, setNetwork] = useState({
    publicIpv4: true,
    publicIpv6: true,
    backups: false,
  });
  const [name, setName] = useState<string | null>(null);

  const type = options.serverTypes.find((entry) => entry.name === serverType);
  const architecture = type?.architecture ?? "x86";
  const city =
    options.locations.find((entry) => entry.code === location)?.city ??
    location;
  const imageGroup = options.images.find((group) =>
    group.versions.some((version) => version.name === image),
  );
  const imageVersion = imageGroup?.versions.find(
    (version) => version.name === image,
  );
  const suggestedName = [
    imageGroup?.flavor ?? "server",
    type ? `${type.memoryGb}gb` : null,
    location,
    "1",
  ]
    .filter(Boolean)
    .join("-");
  const serverName = name ?? suggestedName;
  const nameCheck = serverNameSchema.safeParse(serverName);

  const price = type?.prices.find((entry) => entry.location === location);
  const ipv4 = options.ipPrices.ipv4.find(
    (entry) => entry.location === location,
  );
  const ipv6 = options.ipPrices.ipv6.find(
    (entry) => entry.location === location,
  );
  const backupCents = price
    ? Math.round((price.monthlyCents * options.backupPercent) / 100)
    : null;
  const lines = [
    ...(price && type
      ? [
          {
            label: `${type.name.toUpperCase()} server`,
            monthlyCents: price.monthlyCents,
          },
        ]
      : []),
    ...(network.backups && backupCents !== null
      ? [{ label: "Backups", monthlyCents: backupCents }]
      : []),
    ...(network.publicIpv4 && ipv4
      ? [{ label: "Primary IPv4", monthlyCents: ipv4.monthlyCents }]
      : []),
    ...(network.publicIpv6 && ipv6
      ? [{ label: "Primary IPv6", monthlyCents: ipv6.monthlyCents }]
      : []),
  ];
  const ipMonthly =
    (network.publicIpv4 ? (ipv4?.monthlyCents ?? 0) : 0) +
    (network.publicIpv6 ? (ipv6?.monthlyCents ?? 0) : 0);
  const hourlyMillicents =
    (price?.hourlyMillicents ?? 0) *
      (network.backups ? 1 + options.backupPercent / 100 : 1) +
    (ipMonthly * 1000) / HOURS_PER_MONTH;

  const { servers } = options.quota;
  const blocker = !isLocationCode(location)
    ? "Pick a location."
    : !type || !price || !type.availableIn.includes(location)
      ? `Pick a server type that is available in ${city}.`
      : !image || !imageVersion?.architectures.includes(architecture)
        ? "Pick an operating system."
        : sshKeyIds.length === 0
          ? "Add or pick an SSH key."
          : !network.publicIpv4 && !network.publicIpv6
            ? "Turn on IPv4 or IPv6, so you can reach the server."
            : !nameCheck.success
              ? (nameCheck.error.issues[0]?.message ?? "Check the name.")
              : servers.used >= servers.limit
                ? `Quota reached: ${servers.used} of ${servers.limit} servers. Delete one or ask support.`
                : null;

  const flow = useServerPlan({
    onExecuted: ({ planId, result }) => {
      void queryClient.invalidateQueries({
        queryKey: trpc.servers.list.queryKey(),
      });
      const created = result as { id?: string } | null;
      if (!created?.id) return;
      toast.success(`Launching "${serverName}".`);
      void navigate({
        to: "/servers/$serverId",
        params: { serverId: created.id },
        search: { plan: planId },
      });
    },
  });

  function changeLocation(code: string) {
    setLocation(code);
    if (!type?.availableIn.includes(code)) {
      setServerType(orderableIn(code)[0]?.name ?? null);
    }
  }

  function changeType(next: string) {
    setServerType(next);
    const nextArch = options.serverTypes.find(
      (entry) => entry.name === next,
    )?.architecture;
    if (nextArch && !imageVersion?.architectures.includes(nextArch)) {
      const fallback = imageGroup?.versions.find((version) =>
        version.architectures.includes(nextArch),
      );
      setImage(fallback?.name ?? null);
    }
  }

  function launch() {
    if (blocker !== null || !type || !image || !isLocationCode(location)) {
      return;
    }
    void flow.start({
      operation: "server.create",
      input: {
        name: serverName,
        location,
        serverType: type.name,
        image,
        sshKeyIds,
        ...network,
      },
    });
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Launch server"
        description="Pick where it runs, how big it is and what it boots. You see the exact plan and price before anything starts."
        meta={`${servers.used} of ${servers.limit} servers in use`}
      />
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="flex flex-col gap-4">
          <WizardStep step={1} title="Location" aside={location}>
            <LocationPicker
              locations={options.locations}
              value={location}
              onChange={changeLocation}
            />
          </WizardStep>
          <WizardStep
            step={2}
            title="Server type"
            aside={type?.name.toUpperCase()}
          >
            <ServerTypePicker
              serverTypes={options.serverTypes}
              location={location}
              city={city}
              value={serverType}
              onChange={changeType}
            />
          </WizardStep>
          <WizardStep
            step={3}
            title="Operating system"
            description={
              architecture === "arm" ? "Showing images for Arm64." : undefined
            }
            aside={image}
          >
            <ImagePicker
              images={options.images}
              architecture={architecture}
              value={image}
              onChange={setImage}
            />
          </WizardStep>
          <WizardStep
            step={4}
            title="SSH keys"
            description="These keys can log in as root."
            aside={`${sshKeyIds.length} selected`}
          >
            <SshKeyPicker value={sshKeyIds} onChange={setSshKeyIds} />
          </WizardStep>
          <WizardStep step={5} title="Networking and backups">
            <NetworkOptions
              value={network}
              backupPercent={options.backupPercent}
              prices={{
                ipv4: ipv4?.monthlyCents ?? null,
                ipv6: ipv6?.monthlyCents ?? null,
                backups: backupCents,
              }}
              onChange={(next) => setNetwork({ ...network, ...next })}
            />
          </WizardStep>
          <WizardStep
            step={6}
            title="Name"
            description="Also the hostname. Lowercase letters, digits and hyphens."
          >
            <Field
              label="Server name"
              error={
                nameCheck.success ? null : nameCheck.error.issues[0]?.message
              }
            >
              <Input
                mono
                autoComplete="off"
                spellCheck={false}
                value={serverName}
                onChange={(event) => setName(event.currentTarget.value)}
              />
            </Field>
          </WizardStep>
        </div>
        <div className="lg:sticky lg:top-6">
          <LaunchSummary
            rows={[
              { label: "Location", value: city },
              {
                label: "Type",
                value: type
                  ? `${type.name.toUpperCase()} · ${type.cores} vCPU · ${type.memoryGb} GB`
                  : "—",
              },
              { label: "Image", value: imageVersion?.description ?? "—" },
              {
                label: "Name",
                value: <span className="font-mono">{serverName}</span>,
              },
            ]}
            lines={lines}
            hourlyMillicents={hourlyMillicents}
            blocker={blocker}
            launching={flow.planning}
            onLaunch={launch}
          />
        </div>
      </div>
      {flow.planned ? (
        <PlanConfirmDialog
          plan={flow.planned}
          confirmLabel="Launch server"
          onConfirm={flow.run}
          onClose={flow.close}
        />
      ) : null}
    </div>
  );
}
