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
import { DEFAULT_FIREWALL_NAME } from "~/features/firewalls/firewalls";
import { Rich } from "~/features/i18n/components/Rich";
import { useMessage } from "~/features/i18n/message-catalog";
import { useT } from "~/features/i18n/use-t";
import { useFormat } from "~/features/i18n/use-t";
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
  const format = useFormat();
  const message = useMessage();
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
            label: t("servers.launch.typeServer", {
              type: type.name.toUpperCase(),
            }),
            monthlyCents: price.monthlyCents,
          },
        ]
      : []),
    ...(network.backups && backupCents !== null
      ? [{ label: t("servers.launch.backups"), monthlyCents: backupCents }]
      : []),
    ...(network.publicIpv4 && ipv4
      ? [
          {
            label: t("servers.launch.primaryIpv4"),
            monthlyCents: ipv4.monthlyCents,
          },
        ]
      : []),
    ...(network.publicIpv6 && ipv6
      ? [
          {
            label: t("servers.launch.primaryIpv6"),
            monthlyCents: ipv6.monthlyCents,
          },
        ]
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
    ? t("servers.launch.pickALocation")
    : !type || !price || !(type.availableIn.includes(location) || queued)
      ? t("servers.launch.pickTypeIn", { city })
      : !imageVersion
        ? t("servers.launch.noUbuntu", { type: type.name.toUpperCase() })
        : sshKeyIds.length === 0
          ? t("servers.launch.addOrPickAn")
          : !network.publicIpv4 && !network.publicIpv6 && !privateNetwork
            ? t("servers.launch.turnOnIpv4Or")
            : !nameCheck.success
              ? message(nameCheck.error.issues[0]?.message ?? "") ||
                t("servers.launch.checkTheName")
              : null;

  const flow = usePlannedChange(trpc.servers, {
    onExecuted: ({ plan, result }) => {
      void queryClient.invalidateQueries({
        queryKey: trpc.servers.list.queryKey(),
      });
      const created = result as { id?: string } | null;
      if (!created?.id) return;
      toast.success(t("servers.launch.launching", { name: serverName }));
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
        toast.success(t("servers.launch.queued", { name: serverName, city }));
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
                  ? t("servers.launch.firewallsX86", {
                      name: DEFAULT_FIREWALL_NAME,
                    })
                  : t("servers.launch.firewallsArm", {
                      name: DEFAULT_FIREWALL_NAME,
                    })}{" "}
                <Rich
                  id="servers.launch.changeLater"
                  tags={{
                    link: (children) => (
                      <Link to="/firewalls" className="text-fg underline">
                        {children}
                      </Link>
                    ),
                  }}
                />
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
                description={
                  zone
                    ? t("servers.launch.privateNetworkZone", { zone })
                    : t("servers.launch.privateNetworkSameZone")
                }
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
              { label: t("servers.launch.location"), value: city },
              {
                label: t("servers.launch.type"),
                value: type
                  ? t("servers.launch.typeSpecs", {
                      type: type.name.toUpperCase(),
                      cores: type.cores,
                      memory: type.memoryGb,
                    })
                  : "—",
              },
              {
                label: t("servers.launch.boot"),
                value: imageVersion?.description ?? "—",
              },
              ...(privateNetwork
                ? [
                    {
                      label: t("servers.launch.network"),
                      value: privateNetwork.name,
                    },
                  ]
                : []),
              {
                label: t("servers.launch.firewalls"),
                value:
                  architecture === "x86"
                    ? `${DEFAULT_FIREWALL_NAME}, web`
                    : DEFAULT_FIREWALL_NAME,
              },
              ...(pickedVolumes.length > 0
                ? [
                    {
                      label: t("servers.launch.volumes"),
                      value: format.list(
                        pickedVolumes.map((entry) => entry.name),
                      ),
                    },
                  ]
                : []),
              ...(placementGroup
                ? [
                    {
                      label: t("servers.launch.placement"),
                      value: placementGroup.name,
                    },
                  ]
                : []),
              {
                label: t("servers.launch.name"),
                value: <span className="font-mono">{serverName}</span>,
              },
            ]}
            lines={lines}
            hourlyMillicents={hourlyMillicents}
            blocker={blocker}
            launching={flow.planning}
            queueHint={
              queued
                ? t("servers.launch.queueHint", {
                    city,
                    minutes: STOCK_CHECK_MINUTES,
                  })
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
        title={t("servers.launch.queueTitle", { name: serverName })}
        description={t("servers.launch.queueDescription", {
          type: type?.name.toUpperCase() ?? t("servers.launch.thisType"),
          city,
          minutes: STOCK_CHECK_MINUTES,
        })}
        confirmLabel={t("servers.launchServerWizard.queueLaunch")}
        onConfirm={confirmQueue}
      >
        <dl className="border-line flex flex-col gap-2 border-y py-3 text-sm">
          {[
            { label: t("servers.launch.name"), value: serverName },
            {
              label: t("servers.launch.type"),
              value: type
                ? t("servers.launch.typeSpecs", {
                    type: type.name.toUpperCase(),
                    cores: type.cores,
                    memory: type.memoryGb,
                  })
                : "—",
            },
            { label: t("servers.launch.location"), value: city },
            {
              label: t("servers.launch.perMonth"),
              value: t("common.exclVat", { price: format.money(monthlyCents) }),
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
