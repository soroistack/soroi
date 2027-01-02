import { randomUUID } from "node:crypto";
import {
  accountKeypair,
  accountRecipient,
  type ItemData,
  inboxKemSeed,
  kemPublicOf,
  newAccountKeys,
  newKey,
  newKeypair,
  newSalt,
  openItem,
  openVaultKey,
  sealInboxPrivate,
  sealItem,
  sealKeyset,
  sealOldVaultKey,
  sealRecoveryKeyset,
  sealTo,
  sealVaultKeyFor,
  signKemBundle,
  signKeyBundle,
  toB64url,
} from "@soroi/secrets-crypto";
import { sql } from "drizzle-orm";
import { afterAll, beforeAll, expect, test, vi } from "vitest";
import { endGrants } from "~/features/access/server/end-grants";
import { rotationItems } from "~/features/access/server/rotation";
import { db, pool } from "~/platform/db";
import { appRouter } from "~/platform/root-router";
import { projectAccess } from "~/platform/schema";
import { createTRPCContext } from "~/platform/trpc";

const signedIn = vi.hoisted(() => ({
  user: null as null | { id: string },
  workspaceId: "",
  // The public id of the API token, when a device calls. Null for a browser session.
  tokenId: null as null | string,
  reauthAt: new Date(),
  tokenCreatedAt: new Date(),
}));

vi.mock("~/platform/auth", () => ({
  auth: {
    user: async () => signedIn.user,
    session: async () =>
      signedIn.user && {
        user: signedIn.user,
        session: signedIn.tokenId
          ? {
              id: signedIn.tokenId,
              method: "token",
              createdAt: signedIn.tokenCreatedAt,
            }
          : { id: "browser", method: "cookie", createdAt: new Date() },
        ...(signedIn.tokenId ? {} : { reauthAt: signedIn.reauthAt }),
      },
    tokens: { revoke: vi.fn(async () => ({ ok: true })) },
    workspaces: {
      current: async () => ({
        workspace: { id: signedIn.workspaceId, name: "E2E test" },
        role: "owner",
      }),
    },
  },
}));

const ann = randomUUID();
const ben = randomUUID();
const keys = { [ann]: newAccountKeys(), [ben]: newAccountKeys() };

function as(userId: string, tokenId: string | null = null) {
  signedIn.user = { id: userId };
  signedIn.tokenId = tokenId;
  return appRouter.createCaller(createTRPCContext({ headers: new Headers() }));
}

// Account keys as a client makes them. The server only stores the boxes.
async function createAccount(userId: string) {
  const auk = newKey();
  await as(userId).e2e.account.create({
    salt: toB64url(newSalt()),
    encPublic: toB64url(keys[userId]!.encPublic),
    sigPublic: toB64url(keys[userId]!.sigPublic),
    keyBundleSig: signKeyBundle(keys[userId]!, userId),
    keyset: sealKeyset(auk, keys[userId]!, userId),
    recoveryKeyset: sealRecoveryKeyset(newKey(), keys[userId]!, userId),
  });
}

const login = (password: string): ItemData => ({
  kind: "login",
  name: "Stripe",
  urls: ["https://dashboard.stripe.com"],
  username: "ops@shop.test",
  fields: [
    { id: "password", label: "Password", type: "secret", value: password },
  ],
  notes: "",
  tags: [],
});

beforeAll(async () => {
  const [workspace] = await db
    .execute<{ id: string }>(
      sql`insert into auth.workspaces (name) values ('E2E router test') returning id`,
    )
    .then((result) => result.rows);
  signedIn.workspaceId = workspace!.id;
});

afterAll(async () => {
  await db.execute(sql`delete from secrets.device where user_id in (${ann}, ${ben})`);
  await db.execute(
    sql`delete from auth.workspaces where name = 'E2E router test'`,
  );
  await db.execute(
    sql`delete from secrets.e2e_account where user_id in (${ann}, ${ben})`,
  );
  await pool.end();
});

test("a team vault syncs only ciphertext, shares its key, and changes it after a revoke", async () => {
  await createAccount(ann);
  await createAccount(ben);

  const vaultId = randomUUID();
  const vaultKey = newKey();
  const inbox = newKeypair();
  await as(ann).e2e.vaults.create({
    id: vaultId,
    kind: "team",
    name: "Shop backend",
    inboxPublic: toB64url(inbox.publicKey),
    inboxPrivate: sealInboxPrivate(vaultKey, vaultId, 1, inbox.privateKey),
    myGrant: sealVaultKeyFor(accountRecipient(keys[ann]!), vaultId, 1, vaultKey),
  });

  const itemId = randomUUID();
  const ref = (version: number) => ({ vaultId, itemId, version });
  const push = (
    userId: string,
    baseVersion: number,
    password: string,
    keyVersion = 1,
    key = vaultKey,
  ) =>
    as(userId).e2e.sync.push({
      items: [
        {
          id: itemId,
          vaultId,
          baseVersion,
          keyVersion,
          blob: sealItem(key, ref(baseVersion + 1), login(password)),
          valueChanged: true,
          deleted: false,
        },
      ],
    });

  expect((await push(ann, 0, "first")).results[0]).toMatchObject({
    status: "accepted",
    version: 1,
  });
  const [stored] = await db
    .execute<{ blob: string }>(
      sql`select blob from secrets.item where id = ${itemId}`,
    )
    .then((r) => r.rows);
  expect(stored!.blob).not.toContain("Stripe");
  expect(stored!.blob).not.toContain("first");

  // Ben gets access. He has keys of his own, so Ann's next pull lists him as waiting for the vault key.
  await db
    .insert(projectAccess)
    .values({ projectId: vaultId, userId: ben, canEdit: true, grantedBy: ann });
  const annPull = await as(ann).e2e.sync.pull({});
  const annVault = annPull.vaults.find((vault) => vault.id === vaultId)!;
  expect(annVault.pendingMembers.map((member) => member.userId)).toEqual([ben]);
  expect(annVault.items).toHaveLength(1);

  await as(ann).e2e.vaults.grantKeys({
    vaultId,
    keyVersion: 1,
    grants: [
      {
        userId: ben,
        sealed: sealVaultKeyFor(accountRecipient(keys[ben]!), vaultId, 1, vaultKey),
      },
    ],
  });
  const benVault = (await as(ben).e2e.sync.pull({})).vaults.find(
    (vault) => vault.id === vaultId,
  )!;
  const benKey = openVaultKey(
    accountKeypair(keys[ben]!),
    vaultId,
    1,
    benVault.keys[0]!.myGrant!,
  );
  const opened = openItem(
    { vaultKey: benKey, inbox: () => inbox },
    ref(1),
    benVault.items[0]!.blob,
  );
  expect(opened.fields[0]!.value).toBe("first");
  await as(ben).e2e.items.opened({ itemId, how: "reveal" });

  // A write on top of an old version is a conflict, not an overwrite.
  expect((await push(ben, 1, "from ben")).results[0]).toMatchObject({
    status: "accepted",
    version: 2,
  });
  expect((await push(ann, 1, "stale")).results[0]).toMatchObject({
    status: "conflict",
  });
  expect(await as(ann).e2e.items.history({ itemId })).toHaveLength(2);

  // Only changes after the cursor come back.
  const again = await as(ann).e2e.sync.pull({
    cursors: { [vaultId]: annVault.cursor },
  });
  expect(
    again.vaults
      .find((vault) => vault.id === vaultId)!
      .items.map((row) => row.version),
  ).toEqual([2]);

  // Revoke: Ben's key copies go, and writes wait for a new key.
  await endGrants(db, {
    workspaceId: signedIn.workspaceId,
    userId: ben,
    actorId: ann,
    ip: null,
    projectId: vaultId,
  });
  expect(
    (await as(ben).e2e.sync.pull({})).vaults.some(
      (vault) => vault.id === vaultId,
    ),
  ).toBe(false);
  expect((await push(ann, 2, "blocked")).results[0]).toMatchObject({
    status: "rejected",
  });

  const newVaultKey = newKey();
  const newInbox = newKeypair();
  await expect(
    as(ann).e2e.vaults.rotate({
      vaultId,
      keyVersion: 2,
      inboxPublic: toB64url(newInbox.publicKey),
      inboxPrivate: sealInboxPrivate(
        newVaultKey,
        vaultId,
        2,
        newInbox.privateKey,
      ),
      previousKey: sealOldVaultKey(newVaultKey, vaultId, 1, vaultKey),
      grants: [
        {
          userId: ben,
          sealed: sealVaultKeyFor(
            accountRecipient(keys[ben]!),
            vaultId,
            2,
            newVaultKey,
          ),
        },
      ],
      items: [],
    }),
  ).rejects.toThrow();

  await as(ann).e2e.vaults.rotate({
    vaultId,
    keyVersion: 2,
    inboxPublic: toB64url(newInbox.publicKey),
    inboxPrivate: sealInboxPrivate(
      newVaultKey,
      vaultId,
      2,
      newInbox.privateKey,
    ),
    previousKey: sealOldVaultKey(newVaultKey, vaultId, 1, vaultKey),
    grants: [
      {
        userId: ann,
        sealed: sealVaultKeyFor(accountRecipient(keys[ann]!), vaultId, 2, newVaultKey),
      },
    ],
    items: [
      {
        id: itemId,
        baseVersion: 2,
        blob: sealItem(newVaultKey, ref(3), login("from ben")),
      },
    ],
  });
  // Ben saw the value. It stays on the rotation list until the value changes, not just the key.
  const toRotate = () =>
    rotationItems(db, {
      workspaceId: signedIn.workspaceId,
      projectIds: [vaultId],
    });
  expect(await toRotate()).toMatchObject([
    {
      itemId,
      userId: ben,
      opened: 1,
    },
  ]);
  expect(
    (await push(ann, 3, "after rotate", 2, newVaultKey)).results[0],
  ).toMatchObject({
    status: "accepted",
    version: 4,
  });
  expect(await toRotate()).toEqual([]);
});

test("each person has one personal vault, outside any workspace", async () => {
  const vaultKey = newKey();
  const inbox = newKeypair();
  const create = () => {
    const id = randomUUID();
    return as(ann).e2e.vaults.create({
      id,
      kind: "personal",
      name: "Personal",
      inboxPublic: toB64url(inbox.publicKey),
      inboxPrivate: sealInboxPrivate(vaultKey, id, 1, inbox.privateKey),
      myGrant: sealVaultKeyFor(accountRecipient(keys[ann]!), id, 1, vaultKey),
    });
  };
  const { id } = await create();
  await expect(create()).rejects.toThrow("already have a personal vault");
  expect(
    (await as(ben).e2e.sync.pull({})).vaults.some((vault) => vault.id === id),
  ).toBe(false);
  expect(
    (await as(ann).e2e.sync.pull({})).vaults.find((vault) => vault.id === id)
      ?.kind,
  ).toBe("personal");
  await db.execute(sql`delete from secrets.project where id = ${id}`);
});

test("a new device gets the secret key from a trusted one, and a removed device is locked out", async () => {
  const phone = "phone-0001";
  const desktop = "desktop-0001";
  const pairKey = newKeypair();
  await as(ann, "aaaaaaaaaaaaaaaa").e2e.devices.register({
    deviceId: phone,
    name: "Ann's phone",
    platform: "ios",
    devicePublic: toB64url(newKeypair().publicKey),
  });
  await as(ann, "bbbbbbbbbbbbbbbb").e2e.devices.register({
    deviceId: desktop,
    name: "Ann's laptop",
    platform: "linux",
    devicePublic: toB64url(pairKey.publicKey),
  });
  const { devices } = await as(ann, "bbbbbbbbbbbbbbbb").e2e.devices.list();
  expect(devices.map((row) => [row.name, row.current])).toEqual(
    expect.arrayContaining([
      ["Ann's phone", false],
      ["Ann's laptop", true],
    ]),
  );

  // Ben cannot drop a box on Ann's device.
  const box = sealTo(pairKey, "{}", "pair:" + desktop);
  await expect(
    as(ben).e2e.devices.pair({ deviceId: desktop, box }),
  ).rejects.toThrow();

  await as(ann, "aaaaaaaaaaaaaaaa").e2e.devices.pair({ deviceId: desktop, box });
  expect(
    await as(ann, "bbbbbbbbbbbbbbbb").e2e.devices.pairResult({
      deviceId: desktop,
    }),
  ).toEqual({ box });
  expect(
    await as(ann, "bbbbbbbbbbbbbbbb").e2e.devices.pairResult({
      deviceId: desktop,
    }),
  ).toBeNull();

  // The phone removes the laptop. The laptop's token stops working for vault calls.
  await as(ann, "aaaaaaaaaaaaaaaa").e2e.devices.revoke({ deviceId: desktop });
  await expect(
    as(ann, "bbbbbbbbbbbbbbbb").e2e.sync.pull({}),
  ).rejects.toThrow("This device was removed");
  await expect(as(ann, "bbbbbbbbbbbbbbbb").projects.list()).rejects.toThrow(
    "This device was removed",
  );
  expect(
    (await as(ann, "aaaaaaaaaaaaaaaa").e2e.devices.list()).devices.map(
      (row) => row.name,
    ),
  ).toEqual(["Ann's phone"]);
});

test("a new keyset needs a recent sign-in, from a browser or a new token", async () => {
  const keyset = sealKeyset(newKey(), keys[ben]!, ben);
  const old = new Date(Date.now() - 16 * 60_000);
  signedIn.reauthAt = old;
  signedIn.tokenCreatedAt = old;
  await expect(as(ben).e2e.account.updateKeyset({ keyset })).rejects.toThrow(
    "Sign in again",
  );
  await expect(
    as(ben, "dddddddddddddddd").e2e.account.updateKeyset({ keyset }),
  ).rejects.toThrow("Sign in again");
  expect((await as(ben).e2e.account.get())?.keyset).not.toBe(keyset);

  signedIn.tokenCreatedAt = new Date();
  await as(ben, "dddddddddddddddd").e2e.account.updateKeyset({ keyset });
  expect((await as(ben).e2e.account.get())?.keyset).toBe(keyset);
  signedIn.reauthAt = new Date();
  await as(ben).e2e.account.updateKeyset({ keyset });
});

test("a vault from before ML-KEM gets a hybrid key copy, only for the person who asks", async () => {
  await db.execute(
    sql`delete from secrets.e2e_account where user_id in (${ann}, ${ben})`,
  );
  await db.execute(sql`delete from secrets.device where user_id = ${ann}`);
  await createAccount(ann);
  const vaultId = randomUUID();
  const vaultKey = newKey();
  const inbox = newKeypair();
  await as(ann).e2e.vaults.create({
    id: vaultId,
    kind: "team",
    name: "Old vault",
    inboxPublic: toB64url(inbox.publicKey),
    inboxPrivate: sealInboxPrivate(vaultKey, vaultId, 1, inbox.privateKey),
    myGrant: sealVaultKeyFor(
      { publicKey: keys[ann]!.encPublic },
      vaultId,
      1,
      vaultKey,
    ),
  });
  const me = accountRecipient(keys[ann]!);
  const kem = {
    kemPublic: toB64url(me.kemPublic),
    kemSig: signKemBundle(keys[ann]!, ann),
  };
  const laptop = "cccccccccccccccc";
  await as(ann, laptop).e2e.devices.register({
    deviceId: "old-laptop",
    name: "Laptop",
    platform: "linux",
    devicePublic: toB64url(newKeypair().publicKey),
  });
  // The laptop's app may be too old to open the new box, until it asks for the change itself.
  expect(await as(ann).e2e.account.addKem(kem)).toEqual({ ok: false });
  expect((await as(ann).e2e.account.get())?.kemPublic).toBeNull();
  expect(await as(ann, laptop).e2e.account.addKem(kem)).toEqual({ ok: true });
  const upgrade = {
    vaultId,
    keyVersion: 1,
    myGrant: sealVaultKeyFor(me, vaultId, 1, vaultKey),
    inboxKemPublic: toB64url(kemPublicOf(inboxKemSeed(vaultKey, vaultId, 1))),
  };
  await expect(as(ben).e2e.vaults.upgradeKey(upgrade)).rejects.toThrow();
  await as(ann).e2e.vaults.upgradeKey(upgrade);

  const vault = (await as(ann).e2e.sync.pull({})).vaults.find(
    (row) => row.id === vaultId,
  )!;
  expect(vault.keys[0]).toMatchObject({
    myGrant: upgrade.myGrant,
    inboxKemPublic: upgrade.inboxKemPublic,
  });
  expect(
    openVaultKey(accountKeypair(keys[ann]!), vaultId, 1, upgrade.myGrant),
  ).toEqual(vaultKey);
});
