import type { LocationCode } from "~/features/locations/locations";
import { useState } from "react";
import {
  useMutation,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { ChevronRight, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { formatCents } from "~/features/billing/format-money";
import { DEFAULT_FIREWALL_NAME } from "~/features/firewalls/firewalls";
import { useT } from "~/features/i18n/use-t";
import { LOCATION_CODES } from "~/features/locations/locations";
import { networkZoneOf } from "~/features/networks/networks";
import { PlanConfirmDialog } from "~/features/operations/components/PlanConfirmDialog";
import { usePlannedChange } from "~/features/operations/components/use-planned-change";
import { LaunchSummary } from "~/features/servers/components/LaunchSummary";
import { LocationPicker } from "~/features/servers/components/LocationPicker";
import { NetworkOptions } from "~/features/servers/components/NetworkOptions";
import { PlacementGroupPicker } from "~/features/servers/components/PlacementGroupPicker";
import { PrivateNetworkPicker } from "~/features/servers/components/PrivateNetworkPicker";
import { ServerTypePicker } from "~/features/servers/components/ServerTypePicker";
import { SshKeyPicker } from "~/features/servers/components/SshKeyPicker";
import { VolumePicker } from "~/features/servers/components/VolumePicker";
import { WizardStep } from "~/features/servers/components/WizardStep";
import { serverNameSchema } from "~/features/servers/servers";
import { STOCK_CHECK_MINUTES } from "~/features/servers/stock-wait";
import { useTRPC } from "~/platform/trpc-client";
import { ConfirmDialog } from "~/ui/ConfirmDialog";
import { Field } from "~/ui/Field";
import { Input } from "~/ui/Input";
import { PageHeader } from "~/ui/PageHeader";

const HOURS_PER_MONTH = 730;
// Only x86 Ubuntu becomes an app server, so the wizard offers no other boot source for now.
const DEFAULT_IMAGE = "ubuntu-24.04";

function isLocationCode(code: string): code is LocationCode {
  return LOCATION_CODES.some((entry) => entry === code);
}

export function LaunchServerWizard() {
  const t = useT();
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
  const queueableIn = (
    type: (typeof options.serverTypes)[number] | undefined,
    location: string,
  ) =>
    type?.locked === null &&
    !type.availableIn.includes(location) &&
    type.queueableIn.includes(location);
  // Shared vCPU is the default group: cheapest in stock, else the cheapest that can be queued.
  const defaultTypeIn = (location: string) => {
    const shared = options.serverTypes
      .filter((type) => type.group === "shared" && type.locked === null)
      .sort(
        (a, b) =>
          (a.prices.find((entry) => entry.location === location)
            ?.monthlyCents ?? Number.POSITIVE_INFINITY) -
          (b.prices.find((entry) => entry.location === location)
            ?.monthlyCents ?? Number.POSITIVE_INFINITY),
      );
    return (
      shared.find((type) => type.availableIn.includes(location)) ??
      shared.find((type) => type.queueableIn.includes(location)) ??
      orderableIn(location)[0]
    )?.name;
  };
  const firstLocation =
    options.locations.find((location) => location.code === "fsn1") ??
    options.locations.find((location) => location.availableTypes > 0);

  const [location, setLocation] = useState(firstLocation?.code ?? "");
  const [serverType, setServerType] = useState<string | null>(
    defaultTypeIn(firstLocation?.code ?? "") ?? null,
  );
  const ubuntuVersions = options.images
    .flatMap((group) => group.versions)
    .filter((version) => version.name.startsWith("ubuntu-"));
  const [sshKeyIds, setSshKeyIds] = useState<string[]>(
    sshKeys.map((key) => key.id),
  );
  const [network, setNetwork] = useState({
    publicIpv4: true,
    publicIpv6: true,
    backups: false,
  });
  const [privateNetworkId, setPrivateNetworkId] = useState<string | null>(null);
  const [volumeIds, setVolumeIds] = useState<string[]>([]);
  const [placementGroupId, setPlacementGroupId] = useState<string | null>(null);
  const [name, setName] = useState<string | null>(null);
  const [confirmingQueue, setConfirmingQueue] = useState(false);

  const type = options.serverTypes.find((entry) => entry.name === serverType);
  const architecture = type?.architecture ?? "x86";
  const city =
    options.locations.find((entry) => entry.code === location)?.city ??
    location;
  const bootable = ubuntuVersions.filter((version) =>
    version.architectures.includes(architecture),
  );
  const imageVersion =
    bootable.find((version) => version.name === DEFAULT_IMAGE) ?? bootable[0];
  const zone = networkZoneOf(location);
  const zoneNetworks = options.networks.filter(
    (entry) => zone !== null && entry.zones.includes(zone),
  );
  const localVolumes = options.volumes.filter(
    (entry) => entry.location === location,
  );
  const privateNetwork = zoneNetworks.find(
    (entry) => entry.id === privateNetworkId,
  );
  const pickedVolumes = localVolumes.filter((entry) =>
    volumeIds.includes(entry.id),
  );
  const placementGroup = options.placementGroups.find(
    (entry) => entry.id === placementGroupId,
  );
  const suggestedName = [
    "ubuntu",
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

  const queued = queueableIn(type, location);
  const monthlyCents = lines.reduce((sum, line) => sum + line.monthlyCents, 0);
  const blocker = !isLocationCode(location)
    ? "Pick a location."
    : !type || !price || !(type.availableIn.includes(location) || queued)
      ? `Pick a server type that is available in ${city}.`
      : !imageVersion
        ? `No Ubuntu image is available for ${type.name.toUpperCase()}.`
        : sshKeyIds.length === 0
          ? "Add or pick an SSH key."
          : !network.publicIpv4 && !network.publicIpv6 && !privateNetwork
            ? "Turn on IPv4 or IPv6, or pick a private network, so you can reach the server."
            : !nameCheck.success
              ? (nameCheck.error.issues[0]?.message ?? "Check the name.")
              : null;

  const flow = usePlannedChange(trpc.servers, {
    onExecuted: ({ plan, result }) => {
      void queryClient.invalidateQueries({
        queryKey: trpc.servers.list.queryKey(),
      });
      const created = result as { id?: string } | null;
      if (!created?.id) return;
      toast.success(`Launching "${serverName}".`);
      void navigate({
        to: "/servers/$serverId",
        params: { serverId: created.id },
        search: { plan: plan.id },
      });
    },
  });

  const queueLaunch = useMutation(
    trpc.servers.queueForStock.mutationOptions({
      onSuccess: async () => {
        toast.success(
          `Queued "${serverName}". Soroi Deploy launches it when ${city} has stock.`,
        );
        await queryClient.invalidateQueries({
          queryKey: trpc.servers.stockWaits.queryKey(),
        });
        void navigate({ to: "/servers" });
      },
      onError: (error) => toast.error(error.message),
    }),
  );

  function changeLocation(code: string) {
    setLocation(code);
    const nextZone = networkZoneOf(code);
    const keepNetwork = options.networks.some(
      (entry) =>
        entry.id === privateNetworkId &&
        nextZone !== null &&
        entry.zones.includes(nextZone),
    );
    if (!keepNetwork) setPrivateNetworkId(null);
    setVolumeIds(
      volumeIds.filter((id) =>
        options.volumes.some(
          (entry) => entry.id === id && entry.location === code,
        ),
      ),
    );
    if (!type?.availableIn.includes(code) && !queueableIn(type, code)) {
      setServerType(defaultTypeIn(code) ?? null);
    }
  }

  function createInput() {
    if (
      blocker !== null ||
      !type ||
      !imageVersion ||
      !isLocationCode(location)
    ) {
      return null;
    }
    return {
      name: serverName,
      location,
      serverType: type.name,
      image: imageVersion.name,
      sshKeyIds,
      ...network,
      networkId: privateNetwork?.id,
      firewallIds: [],
      volumeIds: pickedVolumes.map((entry) => entry.id),
      placementGroupId: placementGroup?.id,
      // Every x86 Ubuntu server gets Docker, Caddy and the Dokkr agent, so apps can run on it.
      appServer: architecture === "x86",
    };
  }

  function launch() {
    const input = createInput();
    if (!input) return;
    if (queued) {
      setConfirmingQueue(true);
      return;
    }
    void flow.start({ operation: "server.create", input });
  }

  async function confirmQueue() {
    const input = createInput();
    if (!input) return;
    await queueLaunch.mutateAsync({ operation: "server.create", input });
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={t("servers.launchServerWizard.launchServer")}
        description={t("servers.launchServerWizard.pickWhereItRuns")}
      />
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="flex flex-col gap-4">
          <WizardStep
            step={1}
            title={t("servers.launchServerWizard.location")}
            aside={location}
          >
            <LocationPicker
              locations={options.locations}
              value={location}
              onChange={changeLocation}
            />
          </WizardStep>
          <WizardStep
            step={2}
            title={t("servers.launchServerWizard.serverType")}
            aside={type?.name.toUpperCase()}
          >
            <ServerTypePicker
              serverTypes={options.serverTypes}
              location={location}
              city={city}
              value={serverType}
              onChange={setServerType}
            />
          </WizardStep>
          <WizardStep
            step={3}
            title={t("servers.launchServerWizard.sshKeys")}
            description={t("servers.launchServerWizard.theseKeysCanLog")}
            aside={`${sshKeyIds.length} selected`}
          >
            <SshKeyPicker value={sshKeyIds} onChange={setSshKeyIds} />
          </WizardStep>
          <WizardStep
            step={4}
            title={t(
              "servers.launchServerWizard.networkingFirewallsAndBackups",
            )}
          >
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
            <div className="border-line flex items-start gap-3 border-t pt-4 text-sm">
              <ShieldCheck
                aria-hidden
                className="text-ion mt-0.5 size-4 shrink-0"
              />
              <p className="text-fg-muted">
                <span className="text-fg">
                  {t("servers.launchServerWizard.firewallsAreOnBy")}
                </span>{" "}
                {architecture === "x86"
                  ? `"${DEFAULT_FIREWALL_NAME}" allows SSH (22) and ping, "web" allows HTTP (80) and HTTPS (443). All other inbound traffic is blocked, and outbound mail ports are closed.`
                  : `"${DEFAULT_FIREWALL_NAME}" allows SSH (22) and ping. All other inbound traffic is blocked.`}{" "}
                {t("servers.launchServerWizard.changeThemLaterUnder")}
                <Link to="/firewalls" className="text-fg underline">
                  {t("servers.launchServerWizard.firewalls")}
                </Link>
                .
              </p>
            </div>
          </WizardStep>
          <WizardStep
            step={5}
            title={t("servers.launchServerWizard.name")}
            description={t(
              "servers.launchServerWizard.alsoTheHostnameLowercase",
            )}
          >
            <Field
              label={t("servers.launchServerWizard.serverName")}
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
          <details className="group">
            <summary className="rounded-control text-fg-muted hover:text-fg flex cursor-pointer list-none items-center gap-2 px-1 py-2 text-sm transition-colors [&::-webkit-details-marker]:hidden">
              <ChevronRight
                aria-hidden
                className="size-4 transition-transform duration-200 group-open:rotate-90"
              />
              {t("servers.launchServerWizard.advancedPrivateNetworkVolumes")}
            </summary>
            <div className="mt-2 flex flex-col gap-4">
              <WizardStep
                step={6}
                title={t("servers.launchServerWizard.privateNetwork")}
                description={`Servers in ${zone ?? "the same zone"} talk over it without public traffic.`}
                aside={privateNetwork?.name}
              >
                <PrivateNetworkPicker
                  networks={zoneNetworks}
                  zone={zone}
                  value={privateNetwork?.id ?? null}
                  onChange={setPrivateNetworkId}
                />
              </WizardStep>
              <WizardStep
                step={7}
                title={t("servers.launchServerWizard.volumesAndPlacement")}
                description={t(
                  "servers.launchServerWizard.attachFreeVolumesFrom",
                )}
                aside={
                  pickedVolumes.length > 0
                    ? t("counts.volumes", { count: pickedVolumes.length })
                    : undefined
                }
              >
                <VolumePicker
                  volumes={localVolumes}
                  city={city}
                  value={volumeIds}
                  onChange={setVolumeIds}
                />
                <PlacementGroupPicker
                  groups={options.placementGroups}
                  value={placementGroup?.id ?? null}
                  onChange={setPlacementGroupId}
                />
              </WizardStep>
            </div>
          </details>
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
              {
                label: "Boot",
                value: imageVersion?.description ?? "—",
              },
              ...(privateNetwork
                ? [{ label: "Network", value: privateNetwork.name }]
                : []),
              {
                label: "Firewalls",
                value:
                  architecture === "x86"
                    ? `${DEFAULT_FIREWALL_NAME}, web`
                    : DEFAULT_FIREWALL_NAME,
              },
              ...(pickedVolumes.length > 0
                ? [
                    {
                      label: "Volumes",
                      value: pickedVolumes
                        .map((entry) => entry.name)
                        .join(", "),
                    },
                  ]
                : []),
              ...(placementGroup
                ? [{ label: "Placement", value: placementGroup.name }]
                : []),
              {
                label: "Name",
                value: <span className="font-mono">{serverName}</span>,
              },
            ]}
            lines={lines}
            hourlyMillicents={hourlyMillicents}
            blocker={blocker}
            launching={flow.planning}
            queueHint={
              queued
                ? `Out of stock in ${city}. Soroi Deploy launches it as soon as there is stock, checking every ${STOCK_CHECK_MINUTES} minutes. Billing starts only then.`
                : null
            }
            onLaunch={launch}
          />
        </div>
      </div>
      <PlanConfirmDialog
        change={flow}
        confirmLabel={t("servers.launchServerWizard.launchServer")}
        size="lg"
      />
      <ConfirmDialog
        open={confirmingQueue}
        onOpenChange={setConfirmingQueue}
        size="md"
        title={`Queue "${serverName}"?`}
        description={`${type?.name.toUpperCase() ?? "This type"} is out of stock in ${city}. Soroi Deploy checks every ${STOCK_CHECK_MINUTES} minutes and launches the server as soon as there is stock. Billing starts only then.`}
        confirmLabel={t("servers.launchServerWizard.queueLaunch")}
        onConfirm={confirmQueue}
      >
        <dl className="border-line flex flex-col gap-2 border-y py-3 text-sm">
          {[
            { label: "Name", value: serverName },
            {
              label: "Type",
              value: type
                ? `${type.name.toUpperCase()} · ${type.cores} vCPU · ${type.memoryGb} GB`
                : "—",
            },
            { label: "Location", value: city },
            {
              label: "Per month",
              value: `${formatCents(monthlyCents)}, excl. VAT`,
            },
          ].map((row) => (
            <div key={row.label} className="flex justify-between gap-4">
              <dt className="text-fg-subtle">{row.label}</dt>
              <dd className="text-fg text-right">{row.value}</dd>
            </div>
          ))}
        </dl>
        <p className="text-fg-muted text-sm">
          {t("servers.launchServerWizard.youCanCancelIt")}
        </p>
      </ConfirmDialog>
    </div>
  );
}
