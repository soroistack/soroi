import type { ItemData } from "@soroi/secrets-crypto";
import type { ViewItem, ViewVault } from "~/features/vault/view";
import { describe, expect, it, vi } from "vitest";
import { blankItem } from "~/features/items/item";
import {
  applyAgentEdit,
  findItem,
  findItems,
  undoTarget,
} from "~/features/relay/relay-items";
import { parseSse } from "~/features/relay/sse";

vi.mock("expo/fetch", () => ({ fetch: vi.fn() }));

const vaults: ViewVault[] = [
  { id: "v1", name: "Acme ops", kind: "team", canEdit: true, waiting: false },
  { id: "v2", name: "Later", kind: "team", canEdit: true, waiting: true },
];

function item(id: string, vaultId: string, patch: Partial<ItemData>) {
  return {
    id,
    vaultId,
    data: { ...blankItem(patch.kind ?? "login"), ...patch },
    version: 1,
    updatedAt: "2026-12-06T10:00:00.000Z",
    deletedAt: null,
    source: "user",
    pending: false,
    error: null,
  } satisfies ViewItem;
}

const items: ViewItem[] = [
  item("i1", "v1", {
    name: "Stripe",
    kind: "api_key",
    urls: ["https://dashboard.stripe.com"],
    fields: [{ id: "key", label: "Key", type: "secret", value: "sk_x" }],
  }),
  item("i2", "v1", { name: "AWS root", username: "ops@acme.test" }),
  { ...item("i3", "v1", { name: "Old" }), deletedAt: "2026-12-01T00:00:00Z" },
];

describe("relay items", () => {
  it("finds items by name, site or username and never returns a value", () => {
    const found = findItems(vaults, items, {
      query: "stripe",
      vaultIds: ["v1"],
    });
    expect(found.items).toEqual([
      {
        id: "i1",
        vault: "Acme ops",
        name: "Stripe",
        kind: "api_key",
        sites: ["https://dashboard.stripe.com"],
        username: "",
        fields: ["key"],
        ref: "secret://Acme ops/Stripe/key",
      },
    ]);
    expect(JSON.stringify(found)).not.toContain("sk_x");
    expect(
      findItems(vaults, items, { query: "acme.test", vaultIds: ["v1"] }).items,
    ).toHaveLength(1);
  });

  it("skips the trash and vaults the request did not name", () => {
    expect(
      findItems(vaults, items, { query: "", vaultIds: ["v1"] }).items.map(
        (row) => row.id,
      ),
    ).toEqual(["i1", "i2"]);
    expect(findItems(vaults, items, { query: "", vaultIds: [] }).items).toEqual(
      [],
    );
  });

  it("finds one item by id or by name, in any case", () => {
    expect(findItem(vaults, items, "v1", "i2").item.id).toBe("i2");
    expect(findItem(vaults, items, "v1", "aws ROOT").item.id).toBe("i2");
    expect(() => findItem(vaults, items, "v1", "Old")).toThrow("No item");
    expect(() => findItem(vaults, items, "v2", "x")).toThrow("cannot open");
  });

  it("keeps the fields an agent leaves out", () => {
    const before = items[0]!.data;
    const after = applyAgentEdit(before, {
      fields: { key: "sk_new", webhook: "whsec" },
      url: "https://stripe.com",
    });
    expect(after.fields).toEqual([
      { id: "key", label: "Key", type: "secret", value: "sk_new" },
      { id: "webhook", label: "webhook", type: "secret", value: "whsec" },
    ]);
    expect(after.urls).toEqual(["https://stripe.com"]);
    expect(after.name).toBe("Stripe");
    expect(before.fields[0]!.value).toBe("sk_x");
  });

  it("undoes to the version before the agent's first change in the window", () => {
    const since = Date.parse("2026-12-06T09:00:00Z");
    const agent = "agent:c1";
    const version = (n: number, source: string, at: string) => ({
      version: n,
      data: { ...blankItem("login"), name: `v${n}` },
      source,
      deleted: false,
      updatedAt: at,
    });
    const history = [
      version(1, "user", "2026-12-05T10:00:00Z"),
      version(2, agent, "2026-12-06T09:30:00Z"),
      version(3, agent, "2026-12-06T09:40:00Z"),
    ];
    const mine = { source: agent, updatedAt: "2026-12-06T09:40:00Z" };
    expect(undoTarget(mine, history, agent, since)?.version).toBe(1);
    expect(undoTarget(mine, history.slice(1), agent, since)).toBeNull();
    expect(
      undoTarget({ ...mine, source: "user" }, history, agent, since),
    ).toBeUndefined();
  });
});

describe("server-sent events", () => {
  it("parses events, skips comments and keeps an unfinished event", () => {
    const { events, rest } = parseSse(
      ': ready\n\nevent: request\ndata: {"a":1}\n\n: ping\n\nevent: done\ndata: {"requestId"',
    );
    expect(events).toEqual([{ event: "request", data: '{"a":1}' }]);
    expect(rest).toBe('event: done\ndata: {"requestId"');
    expect(parseSse(`${rest}:"r"}\n\n`).events).toEqual([
      { event: "done", data: '{"requestId":"r"}' },
    ]);
  });
});
