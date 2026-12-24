import { createHash, randomUUID } from "node:crypto";
import type { AccountKeys, ItemData } from "@soroi/secrets-crypto";
import {
  accountRecipient,
  deriveRecoveryKey,
  formatKeyText,
  newAccountKeys,
  newKey,
  newKeypair,
  newSalt,
  sealInboxPrivate,
  sealItem,
  sealKeyset,
  sealOldVaultKey,
  sealRecoveryKeyset,
  sealVaultKeyFor,
  signKemBundle,
  signKeyBundle,
  toB64url,
  unlockKey,
} from "@soroi/secrets-crypto";
import { sql } from "drizzle-orm";
import { ITEM_KINDS } from "~/features/items/item-kinds";
import { auth } from "~/platform/auth";
import { db, pool } from "~/platform/db";
import {
  activity,
  e2eAccount,
  item,
  itemVersion,
  project,
  projectAccess,
  vaultKey,
  vaultKeyGrant,
} from "~/platform/schema";

// Adds Secrets data to the shared demo workspace. Story: Peeter, a contractor, left two days ago.
// Mari made a new vault key, but some Shop items he opened still have their old value,
// so they wait on the Rotation page.
// The people and the Acme workspace come from the account seed: run `pnpm seed` in apps/account first.
const PASSWORD = "soroi-demo-2026";
const MASTER_PASSWORD = "correct horse battery staple";
const WORKSPACE = "Acme";
const ago = (days: number, hours = 0) =>
  new Date(Date.now() - (days * 24 + hours) * 3_600_000);

const people = {
  mari: { email: "mari@soroi.test", name: "Mari Tamm", member: true },
  dev: { email: "dev@soroi.test", name: "Dev Login", member: true },
  jaan: { email: "jaan@soroi.test", name: "Jaan Kask", member: true },
  liis: { email: "liis@soroi.test", name: "Liis Mets", member: true },
  peeter: { email: "peeter@soroi.test", name: "Peeter Saar", member: false },
} as const;
type Person = keyof typeof people;

// Demo only: the same email always gets the same secret key, so a reseed keeps old logins working.
const demoKey = (purpose: string, email: string) =>
  new Uint8Array(
    createHash("sha256").update(`${purpose}:${email}`).digest().subarray(0, 16),
  );

await auth.migrate();
const workspace = await db
  .execute<{ id: string }>(
    sql`select id from auth.workspaces where name = ${WORKSPACE}`,
  )
  .then((result) => result.rows[0]);
if (!workspace) {
  throw new Error("No Acme workspace. Run `pnpm seed` in apps/account first.");
}

const ids = {} as Record<Person, string>;
for (const [key, person] of Object.entries(people) as [
  Person,
  (typeof people)[Person],
][]) {
  const existing = await auth.users.byEmail(person.email);
  if (existing) {
    ids[key] = existing.id;
    continue;
  }
  if (person.member) {
    throw new Error(
      `${person.email} is missing. Run \`pnpm seed\` in apps/account first.`,
    );
  }
  // Peeter already left the workspace, so only the Secrets history knows him.
  const user = await auth.users.create({
    email: person.email,
    password: PASSWORD,
    name: person.name,
    emailVerified: true,
  });
  ids[key] = user.id;
}
const userIds = Object.values(ids);

await db.execute(
  sql`delete from secrets.project where workspace_id = ${workspace.id} or owner_id in ${userIds}`,
);
await db.execute(
  sql`delete from secrets.activity where workspace_id = ${workspace.id}`,
);
await db.execute(
  sql`delete from secrets.share where workspace_id = ${workspace.id}`,
);
await db.execute(sql`delete from secrets.device where user_id in ${userIds}`);
await db.execute(
  sql`delete from secrets.e2e_account where user_id in ${userIds}`,
);

const keys = {} as Record<Person, AccountKeys>;
const kits: { email: string; secretKey: string; recoveryCode: string }[] = [];
for (const person of Object.keys(people) as Person[]) {
  const userId = ids[person];
  const email = people[person].email;
  const salt = newSalt();
  const secretKey = demoKey("secret-key", email);
  const recoveryCode = demoKey("recovery-code", email);
  keys[person] = newAccountKeys();
  const auk = await unlockKey({
    masterPassword: MASTER_PASSWORD,
    secretKey,
    salt,
    accountId: userId,
  });
  await db.insert(e2eAccount).values({
    userId,
    salt: toB64url(salt),
    encPublic: toB64url(keys[person].encPublic),
    sigPublic: toB64url(keys[person].sigPublic),
    keyBundleSig: signKeyBundle(keys[person], userId),
    kemPublic: toB64url(accountRecipient(keys[person]).kemPublic),
    kemSig: signKemBundle(keys[person], userId),
    keyset: sealKeyset(auk, keys[person], userId),
    recoveryKeyset: sealRecoveryKeyset(
      deriveRecoveryKey(recoveryCode, userId),
      keys[person],
      userId,
    ),
  });
  kits.push({
    email,
    secretKey: formatKeyText("A1", secretKey),
    recoveryCode: formatKeyText("R1", recoveryCode),
  });
}

type SeedItem = {
  kind: ItemData["kind"];
  name: string;
  url?: string;
  username?: string;
  value: string;
  notes?: string;
  // Set when the value changed after the vault got its newest key.
  changed?: Date;
};

const itemIds = new Map<string, string>();

async function addVault(spec: {
  kind: "team" | "personal";
  name: string;
  owner: Person;
  grants: [Person, boolean][];
  items: SeedItem[];
  // A member who left. Their grant ends and the vault gets key version 2.
  leaver?: { person: Person; from: Date; to: Date };
}) {
  const vaultId = randomUUID();
  const key1 = newKey();
  const inbox1 = newKeypair();
  const createdAt = ago(30);
  await db.insert(project).values({
    id: vaultId,
    kind: spec.kind,
    workspaceId: spec.kind === "team" ? workspace!.id : null,
    ownerId: spec.kind === "personal" ? ids[spec.owner] : null,
    name: spec.name,
    keyVersion: spec.leaver ? 2 : 1,
    createdBy: ids[spec.owner],
    createdAt,
  });
  await db.insert(vaultKey).values({
    projectId: vaultId,
    keyVersion: 1,
    inboxPublic: toB64url(inbox1.publicKey),
    inboxPrivate: sealInboxPrivate(key1, vaultId, 1, inbox1.privateKey),
    createdBy: ids[spec.owner],
    createdAt,
  });
  let current = { version: 1, key: key1 };
  if (spec.leaver) {
    const key2 = newKey();
    const inbox2 = newKeypair();
    await db.insert(vaultKey).values({
      projectId: vaultId,
      keyVersion: 2,
      inboxPublic: toB64url(inbox2.publicKey),
      inboxPrivate: sealInboxPrivate(key2, vaultId, 2, inbox2.privateKey),
      previousKey: sealOldVaultKey(key2, vaultId, 1, key1),
      createdBy: ids[spec.owner],
      createdAt: spec.leaver.to,
    });
    current = { version: 2, key: key2 };
  }
  for (const [person, canEdit] of spec.kind === "team" ? spec.grants : []) {
    await db.insert(projectAccess).values({
      projectId: vaultId,
      userId: ids[person],
      canEdit,
      grantedBy: ids[spec.owner],
      grantedAt: createdAt,
    });
  }
  for (const [person] of spec.grants) {
    await db.insert(vaultKeyGrant).values({
      projectId: vaultId,
      keyVersion: current.version,
      userId: ids[person],
      sealed: sealVaultKeyFor(
        accountRecipient(keys[person]),
        vaultId,
        current.version,
        current.key,
      ),
      createdBy: ids[spec.owner],
    });
  }
  if (spec.leaver) {
    await db.insert(projectAccess).values({
      projectId: vaultId,
      userId: ids[spec.leaver.person],
      canEdit: false,
      grantedBy: ids[spec.owner],
      grantedAt: spec.leaver.from,
      revokedAt: spec.leaver.to,
      revokedBy: ids[spec.owner],
    });
  }

  for (const seed of spec.items) {
    const id = randomUUID();
    itemIds.set(seed.name, id);
    const field = ITEM_KINDS[seed.kind].field;
    const data: ItemData = {
      kind: seed.kind,
      name: seed.name,
      urls: seed.url ? [seed.url] : [],
      username: seed.username ?? "",
      fields: [{ ...field, value: seed.value }],
      notes: seed.notes ?? "",
      tags: [],
    };
    const versions = seed.changed
      ? [
          { at: ago(20), key: { version: 1, key: key1 } },
          { at: seed.changed, key: current },
        ]
      : [{ at: ago(20), key: { version: 1, key: key1 } }];
    const blobs = versions.map((version, index) => ({
      ...version,
      version: index + 1,
      blob: sealItem(
        version.key.key,
        { vaultId, itemId: id, version: index + 1 },
        data,
      ),
    }));
    const last = blobs[blobs.length - 1]!;
    await db.insert(item).values({
      id,
      projectId: vaultId,
      version: last.version,
      keyVersion: last.key.version,
      blob: last.blob,
      source: "user",
      seq: sql`nextval('secrets.item_seq')`,
      createdBy: ids[spec.owner],
      createdAt: ago(20),
      updatedBy: ids[spec.owner],
      updatedAt: last.at,
      valueChangedAt: last.at,
    });
    await db.insert(itemVersion).values(
      blobs.map((row) => ({
        itemId: id,
        version: row.version,
        keyVersion: row.key.version,
        blob: row.blob,
        source: "user",
        deleted: false,
        valueChanged: true,
        updatedBy: ids[spec.owner],
        updatedAt: row.at,
      })),
    );
  }
  return vaultId;
}

const shopId = await addVault({
  kind: "team",
  name: "Shop backend",
  owner: "mari",
  grants: [
    ["mari", true],
    ["dev", true],
    ["jaan", true],
  ],
  leaver: { person: "peeter", from: ago(14), to: ago(2) },
  items: [
    {
      kind: "api_key",
      name: "Stripe secret key, live",
      url: "https://dashboard.stripe.com/apikeys",
      value: "sk_live_51Hx9demoK3yR0tat3Me7",
    },
    {
      kind: "login",
      name: "Postgres production",
      url: "https://console.hetzner.com",
      username: "shop_owner",
      value: "v8Lq-2mZ_pR7xKc9wE4n",
      notes: "Read replica uses the same user.",
    },
    {
      kind: "env",
      name: "Backend .env, production",
      value:
        "DATABASE_URL=postgres://shop_owner:v8Lq-2mZ_pR7xKc9wE4n@db.internal:5432/shop\nSTRIPE_KEY=sk_live_51Hx9demoK3yR0tat3Me7\nRESEND_API_KEY=re_demo_8f2k1\nSESSION_SECRET=4b1d0c9e7a",
    },
    {
      kind: "login",
      name: "AWS root",
      url: "https://console.aws.amazon.com",
      username: "aws@acme.test",
      value: "Tq7.Nw2-Lp9_Rx4.Vb",
      notes: "MFA device is in the office safe.",
      changed: ago(1),
    },
    {
      kind: "note",
      name: "Courier API contract",
      value: "Account 44812, contract until 2027-06. No credentials in here.",
    },
  ],
});

await addVault({
  kind: "team",
  name: "Marketing site",
  owner: "mari",
  grants: [
    ["mari", true],
    ["dev", true],
    ["liis", false],
  ],
  items: [
    {
      kind: "login",
      name: "Webflow",
      url: "https://webflow.com/dashboard",
      username: "marketing@acme.test",
      value: "Wf-29xLm.Qp7_Zr",
    },
    {
      kind: "login",
      name: "Google Analytics",
      url: "https://analytics.google.com",
      username: "marketing@acme.test",
      value: "Ga.84kTn-Wq2_Lx",
    },
    {
      kind: "api_key",
      name: "Mailchimp API key",
      url: "https://mailchimp.com",
      value: "8c1e5f0a9d2b7e4c-us21",
    },
  ],
});

await addVault({
  kind: "team",
  name: "Mobile app",
  owner: "mari",
  grants: [["mari", true]],
  items: [
    {
      kind: "login",
      name: "App Store Connect",
      url: "https://appstoreconnect.apple.com",
      username: "apple@acme.test",
      value: "As_71pQx-Nm4.Kw",
    },
    {
      kind: "env",
      name: "Firebase service account",
      value:
        "FIREBASE_PROJECT_ID=acme-mobile\nFIREBASE_CLIENT_EMAIL=push@acme-mobile.iam.gserviceaccount.com\nFIREBASE_PRIVATE_KEY=-----BEGIN PRIVATE KEY-----demo",
    },
  ],
});

for (const person of ["mari", "dev", "jaan", "liis"] as const) {
  await addVault({
    kind: "personal",
    name: "Personal",
    owner: person,
    grants: [[person, true]],
    items:
      person === "mari"
        ? [
            {
              kind: "login",
              name: "GitHub",
              url: "https://github.com/login",
              username: "mari-tamm",
              value: "Gh.52nVx-Kp8_Wq",
            },
          ]
        : [],
  });
}

const log = (
  actor: Person,
  action: typeof activity.$inferInsert.action,
  at: Date,
  options: { item?: string; subject?: Person } = {},
) => ({
  workspaceId: workspace.id,
  projectId: shopId,
  itemId: options.item ? (itemIds.get(options.item) ?? null) : null,
  actorId: ids[actor],
  subjectId: options.subject ? ids[options.subject] : null,
  action,
  label: "Shop backend",
  ip: "127.0.0.1",
  at,
});
await db.insert(activity).values([
  log("mari", "vault.create", ago(30)),
  log("mari", "access.grant", ago(14), { subject: "peeter" }),
  log("peeter", "item.reveal", ago(10, 3), { item: "Stripe secret key, live" }),
  log("peeter", "item.copy", ago(10, 2), { item: "Stripe secret key, live" }),
  log("peeter", "item.copy", ago(6), { item: "Backend .env, production" }),
  log("peeter", "item.reveal", ago(5), { item: "AWS root" }),
  log("jaan", "item.copy", ago(3), { item: "Postgres production" }),
  log("mari", "access.revoke", ago(2), { subject: "peeter" }),
  {
    ...log("mari", "person.revoke", ago(2), { subject: "peeter" }),
    projectId: null,
    label: people.peeter.email,
  },
  log("mari", "vault.rotate", ago(2)),
  log("mari", "item.update", ago(1), { item: "AWS root" }),
]);

await pool.end();
console.info(
  `Seeded workspace ${WORKSPACE}. Password for every user: ${PASSWORD}`,
);
console.info(`Master password for every vault: ${MASTER_PASSWORD}`);
for (const kit of kits) {
  console.info(
    `  ${kit.email}  secret key ${kit.secretKey}  recovery code ${kit.recoveryCode}`,
  );
}
