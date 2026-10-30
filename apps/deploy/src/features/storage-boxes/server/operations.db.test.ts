import { describe, expect, it } from "vitest";
import { useEdgeTestWorkspace } from "~/features/load-balancers/server/edge-test-workspace";

const databaseUrl = process.env.TEST_DATABASE_URL;

describe.skipIf(!databaseUrl)("Storage Box operations (database)", () => {
  const t = useEdgeTestWorkspace(databaseUrl);

  async function onlyBox(workspaceId: string) {
    const { db, cloud } = t.get();
    const [row] = await cloud.listResources(db, workspaceId, "storage_box");
    if (!row) throw new Error("No Storage Box row.");
    return row;
  }

  async function reveal(
    member: Awaited<ReturnType<typeof t.createMember>>,
    secretId: string,
  ) {
    const { revealPassword } =
      await import("~/features/storage-boxes/server/service");
    return revealPassword(t.get().db, {
      workspaceId: member.workspace.id,
      userId: member.user.id,
      secretId,
    });
  }

  it("prices the plan from the Storage Box types and refuses types not sold in a location", async () => {
    const { db, billing, storageBoxTypes, ops } = t.get();
    const member = await t.createMember();
    const draft = await ops.storageBox.create.plan(
      { db, workspace: member.workspace, actor: member.actor },
      {
        name: "backups",
        type: "bx11",
        location: "fsn1",
        access: {
          ssh: true,
          samba: false,
          webdav: false,
          zfs: false,
          reachableExternally: false,
        },
      },
    );
    const quote = await billing.quoteStorageBox(
      { type: "bx11", location: "fsn1" },
      storageBoxTypes,
    );
    expect(draft).toMatchObject({
      paid: true,
      destructive: false,
      cost: { monthlyCents: quote.monthlyCents },
    });
    expect(draft.effects.join(" ")).toContain("1.0 TB");
    await expect(
      t.run(member, "storage_box.create", {
        name: "x",
        type: "bx11",
        location: "nbg1",
      }),
    ).rejects.toThrow(/not sold in Nuremberg/);
  });

  it("creates a box, reveals its password once and keeps it out of plans and audit", async () => {
    const member = await t.createMember();
    const other = await t.createMember();
    const created = await t.runOk(member, "storage_box.create", {
      name: "backups",
      type: "bx11",
      location: "fsn1",
    });
    expect(created.decision).toEqual({ outcome: "confirm" });
    const { secretId } = created.result as { secretId: string };
    const box = await onlyBox(member.workspace.id);
    expect(await t.usageOf(member.workspace.id)).toMatchObject([
      {
        resourceRef: `${t.state.projectId}:storage_box:${box.hetznerId}`,
        kind: "storage_box",
        endedAt: null,
      },
    ]);

    expect(await reveal(other, secretId)).toBeNull();
    const first = await reveal(member, secretId);
    expect(first?.username).toBe(box.data.username);
    expect(first?.password).toMatch(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{28}$/);
    expect(await reveal(member, secretId)).toBeNull();
    const stored = await t.storedText(member.workspace.id);
    expect(stored).not.toContain(first?.password ?? "-");

    const reset = await t.runOk(member, "storage_box.reset_password", {
      storageBoxId: box.id,
    });
    expect(reset.plan.destructive).toBe(true);
    const again = await reveal(
      member,
      (reset.result as { secretId: string }).secretId,
    );
    expect(again?.password).not.toBe(first?.password);
    expect(await t.storedText(member.workspace.id)).not.toContain(
      again?.password ?? "-",
    );
  });

  it("manages access, sub-accounts, snapshots, type and delete", async () => {
    const { db } = t.get();
    const member = await t.createMember();
    const other = await t.createMember();
    await t.runOk(member, "storage_box.create", {
      name: "files",
      type: "bx11",
      location: "hel1",
    });
    const box = await onlyBox(member.workspace.id);
    const { getStorageBoxDetail, refreshStorageBox } =
      await import("~/features/storage-boxes/server/service");
    // Creation is not waited for. A refresh sees the box active.
    await refreshStorageBox(db, member.workspace.id, box.id, t.get().cloudDeps);

    const opened = await t.runOk(member, "storage_box.update_access_settings", {
      storageBoxId: box.id,
      access: { samba: true },
    });
    expect(opened.plan.destructive).toBe(false);
    const closed = await t.run(member, "storage_box.update_access_settings", {
      storageBoxId: box.id,
      access: { samba: false },
    });
    expect(closed.planned.plan.destructive).toBe(true);

    const sub = await t.runOk(member, "storage_box.create_subaccount", {
      storageBoxId: box.id,
      homeDirectory: "backups/web-1",
      access: { readonly: true },
    });
    const subResult = sub.result as { subaccountId: number; secretId: string };
    expect((await reveal(member, subResult.secretId))?.username).toMatch(
      /-sub1$/,
    );
    const snapshot = await t.runOk(member, "storage_box.create_snapshot", {
      storageBoxId: box.id,
      description: "before upgrade",
    });
    await t.runOk(member, "storage_box.enable_snapshot_plan", {
      storageBoxId: box.id,
      maxSnapshots: 7,
      hour: 3,
      minute: 30,
    });
    let detail = await getStorageBoxDetail(db, {
      workspaceId: member.workspace.id,
      userId: member.user.id,
      storageBoxId: box.id,
    });
    expect(detail).toMatchObject({
      status: "active",
      access: { samba: false, ssh: true },
      snapshotPlan: { maxSnapshots: 7, hour: 3, minute: 30 },
      subaccounts: [
        {
          id: subResult.subaccountId,
          homeDirectory: "backups/web-1",
          access: { readonly: true },
        },
      ],
      snapshots: [{ description: "before upgrade" }],
      pendingReveals: [{ username: box.data.username }],
    });

    const changed = await t.runOk(member, "storage_box.change_type", {
      storageBoxId: box.id,
      type: "bx21",
    });
    expect(changed.plan.paid).toBe(true);
    const usage = await t.usageOf(member.workspace.id);
    expect(usage).toHaveLength(2);
    expect(usage[1]?.label).toContain("BX21");

    await t.runOk(member, "storage_box.delete_snapshot", {
      storageBoxId: box.id,
      snapshotId: (snapshot.result as { snapshotId: number }).snapshotId,
    });
    await t.runOk(member, "storage_box.disable_snapshot_plan", {
      storageBoxId: box.id,
    });
    await t.runOk(member, "storage_box.delete_subaccount", {
      storageBoxId: box.id,
      subaccountId: subResult.subaccountId,
    });
    detail = await getStorageBoxDetail(db, {
      workspaceId: member.workspace.id,
      storageBoxId: box.id,
    });
    expect(detail).toMatchObject({
      subaccounts: [],
      snapshots: [],
      snapshotPlan: null,
    });

    await expect(
      t.run(other, "storage_box.delete", { storageBoxId: box.id }),
    ).rejects.toMatchObject({ message: "Storage Box not found." });
    const deleted = await t.runOk(member, "storage_box.delete", {
      storageBoxId: box.id,
    });
    expect(deleted.plan.destructive).toBe(true);
    expect(
      (await t.usageOf(member.workspace.id)).every(
        (row) => row.endedAt !== null,
      ),
    ).toBe(true);
  });

  it("scopes the MCP tools and never returns passwords", async () => {
    const owner = await t.createMember();
    const other = await t.createMember();
    await t.runOk(owner, "storage_box.create", {
      name: "mine",
      type: "bx11",
      location: "fsn1",
    });
    const box = await onlyBox(owner.workspace.id);
    const { listStorageBoxesTool, getStorageBoxTool } =
      await import("~/features/storage-boxes/server/mcp-tools");
    expect(
      (await listStorageBoxesTool.run(t.mcpContext(owner), {})).data,
    ).toMatchObject([{ id: box.id, name: "mine" }]);
    expect(
      (await listStorageBoxesTool.run(t.mcpContext(other), {})).data,
    ).toEqual([]);
    await expect(
      getStorageBoxTool.run(t.mcpContext(other), { storageBoxId: box.id }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
    const own = await getStorageBoxTool.run(t.mcpContext(owner), {
      storageBoxId: box.id,
    });
    expect(own.data).not.toHaveProperty("pendingReveals");
    expect(JSON.stringify(own.data)).not.toMatch(/password/i);
  });
});
