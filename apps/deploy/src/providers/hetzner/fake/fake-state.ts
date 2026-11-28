import type {
  CloudResponse,
  StorageBoxResponse,
} from "~/providers/hetzner/client";
import type { Clock } from "~/providers/hetzner/clock";
import { findFakeLocation } from "~/providers/hetzner/fake/catalog";

export type RawAction = CloudResponse<"/actions">["actions"][number];
export type RawServer = CloudResponse<"/servers">["servers"][number];
export type RawSshKey = CloudResponse<"/ssh_keys">["ssh_keys"][number];
export type RawVolume = CloudResponse<"/volumes">["volumes"][number];
export type RawNetwork = CloudResponse<"/networks">["networks"][number];
export type RawFirewall = CloudResponse<"/firewalls">["firewalls"][number];
export type RawPrimaryIp = CloudResponse<"/primary_ips">["primary_ips"][number];
export type RawFloatingIp =
  CloudResponse<"/floating_ips">["floating_ips"][number];
export type RawLoadBalancer =
  CloudResponse<"/load_balancers">["load_balancers"][number];
export type RawCertificate =
  CloudResponse<"/certificates">["certificates"][number];
export type RawPlacementGroup =
  CloudResponse<"/placement_groups">["placement_groups"][number];
export type RawZone = CloudResponse<"/zones">["zones"][number];
export type RawImage = CloudResponse<"/images">["images"][number];
export type RawRecordSet =
  CloudResponse<"/zones/{id_or_name}/rrsets">["rrsets"][number];
export type RawStorageBox =
  StorageBoxResponse<"/storage_boxes">["storage_boxes"][number];
export type RawStorageBoxSubaccount =
  StorageBoxResponse<"/storage_boxes/{id}/subaccounts">["subaccounts"][number];
export type RawStorageBoxSnapshot =
  StorageBoxResponse<"/storage_boxes/{id}/snapshots">["snapshots"][number];

export interface FakeState {
  servers: RawServer[];
  sshKeys: RawSshKey[];
  volumes: RawVolume[];
  networks: RawNetwork[];
  firewalls: RawFirewall[];
  primaryIps: RawPrimaryIp[];
  floatingIps: RawFloatingIp[];
  loadBalancers: RawLoadBalancer[];
  certificates: RawCertificate[];
  placementGroups: RawPlacementGroup[];
  // Snapshots and backups. System and app images come from the static catalog.
  images: RawImage[];
  zones: RawZone[];
  rrsets: RawRecordSet[];
  storageBoxes: RawStorageBox[];
  storageBoxSubaccounts: RawStorageBoxSubaccount[];
  storageBoxSnapshots: RawStorageBoxSnapshot[];
  // Not in the API: the last password each sub-account got, so tests can compare it.
  storageBoxSubaccountPasswords: Record<number, string>;
  // Not in the API: stock that tests and the dev control route changed, keyed "cx33:hel1".
  serverTypeStock: Record<string, boolean>;
}

interface FakeAction {
  raw: RawAction;
  startedAt: number;
  finishAt: number;
  onDone?: () => void;
}

export type FakeEngine = ReturnType<typeof createFakeEngine>;

// Holds the fake's resources and its actions. Actions finish by clock time, and their effects apply on the next request.
export function createFakeEngine(options: {
  clock: Clock;
  actionDurationMs: number;
  seed: boolean;
  firstId?: number;
}) {
  const { clock } = options;
  let lastId = (options.firstId ?? 1001) - 1;
  const actions: FakeAction[] = [];
  const state: FakeState = options.seed ? seedState(clock.now()) : emptyState();

  function isoNow() {
    return new Date(clock.now()).toISOString();
  }

  function settle() {
    const now = clock.now();
    const due = actions
      .filter(
        (action) => action.raw.status === "running" && action.finishAt <= now,
      )
      .sort((a, b) => a.finishAt - b.finishAt);
    for (const action of due) {
      action.raw.status = "success";
      action.raw.progress = 100;
      action.raw.finished = new Date(action.finishAt).toISOString();
      action.onDone?.();
    }
    for (const action of actions) {
      if (action.raw.status !== "running") continue;
      const elapsed = now - action.startedAt;
      const total = Math.max(1, action.finishAt - action.startedAt);
      action.raw.progress = Math.min(99, Math.floor((elapsed / total) * 100));
    }
  }

  return {
    state,
    nextId: () => ++lastId,
    isoNow,
    settle,

    startAction(
      command: string,
      resources: RawAction["resources"],
      onDone?: () => void,
    ): RawAction {
      const startedAt = clock.now();
      const raw: RawAction = {
        id: ++lastId,
        command,
        status: "running",
        started: new Date(startedAt).toISOString(),
        finished: null,
        progress: 0,
        resources,
        error: null,
      };
      actions.push({
        raw,
        startedAt,
        finishAt: startedAt + options.actionDurationMs,
        onDone,
      });
      return structuredClone(raw);
    },

    findActions(ids: number[]) {
      return actions
        .filter((action) => ids.includes(action.raw.id))
        .map((action) => structuredClone(action.raw));
    },

    hasRunningAction(type: string, id: number) {
      return actions.some(
        (action) =>
          action.raw.status === "running" &&
          action.raw.resources.some(
            (resource) => resource.type === type && resource.id === id,
          ),
      );
    },
  };
}

function emptyState(): FakeState {
  return {
    servers: [],
    sshKeys: [],
    volumes: [],
    networks: [],
    firewalls: [],
    primaryIps: [],
    floatingIps: [],
    loadBalancers: [],
    certificates: [],
    placementGroups: [],
    images: [],
    zones: [],
    rrsets: [],
    storageBoxes: [],
    storageBoxSubaccounts: [],
    storageBoxSnapshots: [],
    storageBoxSubaccountPasswords: {},
    serverTypeStock: {},
  };
}

// A small project so the dev console has something to show.
function seedState(now: number): FakeState {
  const created = new Date(now - 86_400_000).toISOString();
  const fsn1 = findFakeLocation("fsn1");
  if (!fsn1) throw new Error("Fake catalog has no fsn1");
  return {
    ...emptyState(),
    networks: [
      {
        id: 10,
        name: "dokkr-private",
        ip_range: "10.0.0.0/16",
        subnets: [
          {
            type: "cloud",
            ip_range: "10.0.1.0/24",
            network_zone: "eu-central",
            gateway: "10.0.0.1",
          },
        ],
        routes: [],
        servers: [],
        load_balancers: [],
        protection: { delete: false },
        labels: {},
        created,
        expose_routes_to_vswitch: false,
      },
    ],
    firewalls: [
      {
        id: 20,
        name: "dokkr-default",
        labels: {},
        created,
        rules: [
          {
            description: "SSH",
            direction: "in",
            source_ips: ["0.0.0.0/0", "::/0"],
            destination_ips: [],
            protocol: "tcp",
            port: "22",
          },
          {
            description: "HTTPS out",
            direction: "out",
            source_ips: [],
            destination_ips: ["0.0.0.0/0", "::/0"],
            protocol: "tcp",
            port: "443",
          },
        ],
        applied_to: [],
      },
    ],
    volumes: [
      {
        id: 30,
        created,
        name: "dokkr-data",
        server: null,
        assignee: null,
        location: fsn1,
        size: 10,
        linux_device: "/dev/disk/by-id/scsi-0HC_Volume_30",
        protection: { delete: false },
        labels: {},
        status: "available",
        format: "ext4",
      },
    ],
    zones: [
      {
        id: 40,
        name: "dokkr.test",
        mode: "primary",
        created,
        labels: {},
        protection: { delete: false },
        ttl: 3600,
        status: "ok",
        record_count: 2,
        authoritative_nameservers: {
          assigned: ["hydrogen.ns.hetzner.com.", "oxygen.ns.hetzner.com."],
          delegated: [],
          delegation_last_check: null,
          delegation_status: "unknown",
        },
        registrar: "other",
      },
    ],
    rrsets: [
      {
        id: "@/NS",
        name: "@",
        type: "NS",
        ttl: null,
        labels: {},
        protection: { change: false },
        records: [
          { value: "hydrogen.ns.hetzner.com." },
          { value: "oxygen.ns.hetzner.com." },
        ],
        zone: 40,
      },
      {
        id: "www/A",
        name: "www",
        type: "A",
        ttl: 300,
        labels: {},
        protection: { change: false },
        records: [{ value: "192.0.2.10", comment: "web" }],
        zone: 40,
      },
    ],
    storageBoxes: [
      {
        id: 50,
        name: "dokkr-backups",
        storage_box_type: {
          id: 1,
          name: "bx11",
          description: "BX11",
          snapshot_limit: 10,
          automatic_snapshot_limit: 10,
          subaccounts_limit: 100,
          size: 1024 ** 4,
          prices: [],
          deprecation: null,
        },
        location: fsn1,
        access_settings: {
          reachable_externally: false,
          samba_enabled: false,
          ssh_enabled: true,
          webdav_enabled: false,
          zfs_enabled: false,
        },
        snapshot_plan: null,
        protection: { delete: false },
        labels: {},
        status: "active",
        username: "u50",
        server: "u50.your-storagebox.de",
        system: "FSN1-BX1",
        stats: { size: 0, size_data: 0, size_snapshots: 0 },
        created,
      },
    ],
  };
}
