import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { useEdgeTestWorkspace } from "~/features/load-balancers/server/edge-test-workspace";
import {
  OTHER_PRIVATE_KEY,
  TEST_CERTIFICATE,
  TEST_PRIVATE_KEY,
} from "~/providers/hetzner/fake/test-certificate";

const databaseUrl = process.env.TEST_DATABASE_URL;

describe.skipIf(!databaseUrl)("Certificate operations (database)", () => {
  const t = useEdgeTestWorkspace(databaseUrl);

  it("issues managed certificates only for domains in the workspace's zones", async () => {
    const { db } = t.get();
    const member = await t.createMember();
    const other = await t.createMember();
    const zone = `certs-${Date.now().toString(36)}.com`;
    await expect(
      t.run(member, "certificate.create", {
        name: "site",
        domainNames: [zone],
      }),
    ).rejects.toThrow(/not in a DNS zone of this workspace/);
    await t.runOk(member, "zone.create", { name: zone });
    await expect(
      t.run(other, "certificate.create", {
        name: "steal",
        domainNames: [`*.${zone}`],
      }),
    ).rejects.toThrow(/not in a DNS zone/);
    const created = await t.runOk(member, "certificate.create", {
      name: "site",
      domainNames: [zone, `*.${zone}`],
    });
    expect(created.plan).toMatchObject({ paid: false, destructive: false });
    const { listCertificates } =
      await import("~/features/certificates/server/service");
    expect(await listCertificates(db, member.workspace.id)).toMatchObject([
      { name: "site", type: "managed", domainNames: [zone, `*.${zone}`] },
    ]);
    expect(await listCertificates(db, other.workspace.id)).toEqual([]);
  });

  it("uploads a certificate without storing or returning the private key", async () => {
    const { db } = t.get();
    const member = await t.createMember();
    const { stashPrivateKey, takePrivateKey } =
      await import("~/features/certificates/server/private-key-stash");

    await expect(
      t.runOk(member, "certificate.upload", {
        name: "missing",
        certificate: TEST_CERTIFICATE,
        privateKeyRef: randomUUID(),
      }),
    ).rejects.toThrow(/private key is gone/);

    const wrongRef = randomUUID();
    stashPrivateKey(wrongRef, OTHER_PRIVATE_KEY);
    await expect(
      t.runOk(member, "certificate.upload", {
        name: "wrong",
        certificate: TEST_CERTIFICATE,
        privateKeyRef: wrongRef,
      }),
    ).rejects.toThrow(/does not belong/);

    const ref = randomUUID();
    stashPrivateKey(ref, TEST_PRIVATE_KEY);
    const uploaded = await t.runOk(member, "certificate.upload", {
      name: "shop",
      certificate: TEST_CERTIFICATE,
      privateKeyRef: ref,
    });
    expect(uploaded.result).toMatchObject({
      name: "shop",
      domainNames: ["shop.example.com", "www.shop.example.com"],
    });
    expect(takePrivateKey(ref)).toBeNull();
    const stored = await t.storedText(member.workspace.id);
    expect(stored).not.toContain("PRIVATE KEY");
    expect(stored).not.toContain(TEST_PRIVATE_KEY.split("\n")[1]);

    const { listCertificates } =
      await import("~/features/certificates/server/service");
    const [certificate] = await listCertificates(db, member.workspace.id);
    if (!certificate) throw new Error("No certificate.");
    expect(certificate.status).toBe("ready");
    const deleted = await t.runOk(member, "certificate.delete", {
      certificateId: certificate.id,
    });
    expect(deleted.plan.destructive).toBe(true);
    expect(await listCertificates(db, member.workspace.id)).toEqual([]);
  });

  it("scopes list_certificates to the workspace", async () => {
    const owner = await t.createMember();
    const other = await t.createMember();
    const { stashPrivateKey } =
      await import("~/features/certificates/server/private-key-stash");
    const ref = randomUUID();
    stashPrivateKey(ref, TEST_PRIVATE_KEY);
    await t.runOk(owner, "certificate.upload", {
      name: "mine",
      certificate: TEST_CERTIFICATE,
      privateKeyRef: ref,
    });
    const { listCertificatesTool } =
      await import("~/features/certificates/server/mcp-tools");
    expect(
      (await listCertificatesTool.run(t.mcpContext(owner), {})).data,
    ).toMatchObject([{ name: "mine" }]);
    expect(
      (await listCertificatesTool.run(t.mcpContext(other), {})).data,
    ).toEqual([]);
  });
});
