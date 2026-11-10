import type { LocationCode } from "~/features/locations/locations";
import type { BootSource } from "~/features/servers/boot-source";
import { useState } from "react";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import {
  DEFAULT_FIREWALL_NAME,
  MAX_TENANT_FIREWALLS_PER_SERVER,
} from "~/features/firewalls/firewalls";
import { LOCATION_CODES } from "~/features/locations/locations";
import { networkZoneOf } from "~/features/networks/networks";
import { PlanConfirmDialog } from "~/features/operations/components/PlanConfirmDialog";
import { usePlannedChange } from "~/features/operations/components/use-planned-change";
import { snapshotMismatch } from "~/features/servers/boot-source";
import { BootSourcePicker } from "~/features/servers/components/BootSourcePicker";
import { FirewallPicker } from "~/features/servers/components/FirewallPicker";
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
  const [bootKind, setBootKind] = useState<BootSource["kind"]>("image");
  const [snapshotId, setSnapshotId] = useState<string | null>(null);
  const [sshKeyIds, setSshKeyIds] = useState<string[]>(
    sshKeys.slice(0, 1).map((key) => key.id),
  );
  const [network, setNetwork] = useState({
    publicIpv4: true,
    publicIpv6: true,
    backups: false,
  });
  const [privateNetworkId, setPrivateNetworkId] = useState<string | null>(null);
  // Empty means the workspace's "default" firewall.
  const [firewallIds, setFirewallIds] = useState<string[]>([]);
  const [volumeIds, setVolumeIds] = useState<string[]>([]);
  const [placementGroupId, setPlacementGroupId] = useState<string | null>(null);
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
  const snapshot =
    bootKind === "snapshot"
      ? options.snapshots.find((entry) => entry.id === snapshotId)
      : undefined;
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
  const pickedFirewalls = options.firewalls.filter((entry) =>
    firewallIds.includes(entry.id),
  );
  const pickedVolumes = localVolumes.filter((entry) =>
    volumeIds.includes(entry.id),
  );
  const placementGroup = options.placementGroups.find(
    (entry) => entry.id === placementGroupId,
  );
  const suggestedName = [
    (bootKind === "snapshot" ? snapshot?.osFlavor : imageGroup?.flavor) ??
      "server",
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
      : bootBlocker()
        ? bootBlocker()
        : sshKeyIds.length === 0
          ? "Add or pick an SSH key."
          : !network.publicIpv4 && !network.publicIpv6 && !privateNetwork
            ? "Turn on IPv4 or IPv6, or pick a private network, so you can reach the server."
            : !nameCheck.success
              ? (nameCheck.error.issues[0]?.message ?? "Check the name.")
              : servers.used >= servers.limit
                ? `Quota reached: ${servers.used} of ${servers.limit} servers. Delete one or ask support.`
                : null;

  function bootBlocker() {
    if (bootKind === "image") {
      return !image || !imageVersion?.architectures.includes(architecture)
        ? "Pick an operating system."
        : null;
    }
    if (!snapshot) return "Pick a snapshot to boot from.";
    return snapshotMismatch(snapshot, architecture, type?.diskGb ?? null);
  }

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

  function changeBoot(next: BootSource) {
    setBootKind(next.kind);
    if (next.kind === "image") setImage(next.image);
    else setSnapshotId(next.snapshotId);
  }

  function launch() {
    if (blocker !== null || !type || !isLocationCode(location)) return;
    const boot =
      bootKind === "snapshot" && snapshot
        ? { snapshotId: snapshot.id }
        : image
          ? { image }
          : null;
    if (!boot) return;
    void flow.start({
      operation: "server.create",
      input: {
        name: serverName,
        location,
        serverType: type.name,
        ...boot,
        sshKeyIds,
        ...network,
        networkId: privateNetwork?.id,
        firewallIds: pickedFirewalls.map((entry) => entry.id),
        volumeIds: pickedVolumes.map((entry) => entry.id),
        placementGroupId: placementGroup?.id,
        // Every Ubuntu server gets Docker, Caddy and the Orbit agent, so apps can run on it.
        appServer: boot.image?.startsWith("ubuntu-") === true,
      },
    });
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Launch server"
        description="Pick where it runs and how big it is. Keep Ubuntu: Orbit then sets it up for apps with Docker, HTTPS and its agent. You see the plan and Hetzner's price before anything starts."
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
            title="Boot from"
            description={
              architecture === "arm" ? "Showing images for Arm64." : undefined
            }
            aside={bootKind === "snapshot" ? snapshot?.name : image}
          >
            <BootSourcePicker
              images={options.images}
              snapshots={options.snapshots}
              architecture={architecture}
              diskGb={type?.diskGb ?? null}
              value={
                bootKind === "image"
                  ? { kind: "image", image }
                  : { kind: "snapshot", snapshotId }
              }
              image={image}
              onChange={changeBoot}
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
            title="Private network"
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
            title="Firewalls"
            description={`Inbound traffic is blocked unless a firewall allows it. Pick up to ${MAX_TENANT_FIREWALLS_PER_SERVER}.`}
            aside={
              pickedFirewalls.length === 0
                ? DEFAULT_FIREWALL_NAME
                : `${pickedFirewalls.length} selected`
            }
          >
            <FirewallPicker
              firewalls={options.firewalls}
              value={firewallIds}
              max={MAX_TENANT_FIREWALLS_PER_SERVER}
              onChange={setFirewallIds}
            />
          </WizardStep>
          <WizardStep
            step={8}
            title="Volumes and placement"
            description="Attach free volumes from this location. A spread placement group keeps servers on different hosts."
            aside={
              pickedVolumes.length > 0
                ? `${pickedVolumes.length} ${pickedVolumes.length === 1 ? "volume" : "volumes"}`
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
          <WizardStep
            step={9}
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
              {
                label: "Boot",
                value:
                  bootKind === "snapshot"
                    ? (snapshot?.name ?? "—")
                    : (imageVersion?.description ?? "—"),
              },
              ...(privateNetwork
                ? [{ label: "Network", value: privateNetwork.name }]
                : []),
              {
                label: "Firewalls",
                value:
                  pickedFirewalls.length > 0
                    ? pickedFirewalls.map((entry) => entry.name).join(", ")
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
            onLaunch={launch}
          />
        </div>
      </div>
      <PlanConfirmDialog change={flow} confirmLabel="Launch server" />
    </div>
  );
}
