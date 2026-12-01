import { randomUUID } from "node:crypto";
import type { SecretInput } from "~/features/secrets/secret-kinds";
import { sql } from "drizzle-orm";
import { cleanSecret } from "~/features/secrets/secret-kinds";
import { sealFields } from "~/features/secrets/server/sealing";
import { createProjectKey } from "~/features/vault/server/project-key";
import { auth } from "~/platform/auth";
import { db, pool } from "~/platform/db";
import { activity, project, projectAccess, secret } from "~/platform/schema";

// Adds Secrets data to the shared demo workspace. Story: Peeter, a contractor, left two days ago.
// Some of the Shop secrets he opened are still unchanged, so they wait on the Rotation page.
// The people and the Acme workspace come from the account seed: run `pnpm seed` in apps/account first.
const PASSWORD = "soroi-demo-2026";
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

await auth.migrate();
const workspace = await db
  .execute<{ id: string }>(
    sql`select id from auth.workspaces where name = ${WORKSPACE}`,
  )
  .then((result) => result.rows[0]);
if (!workspace) {
  throw new Error("No Acme workspace. Run `pnpm seed` in apps/account first.");
}
await db.execute(
  sql`delete from secrets.project where workspace_id = ${workspace.id}`,
);
await db.execute(
  sql`delete from secrets.activity where workspace_id = ${workspace.id}`,
);
await db.execute(
  sql`delete from secrets.share where workspace_id = ${workspace.id}`,
);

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

type SeedSecret = Omit<SecretInput, "fields"> & {
  fields: Record<string, string>;
  changed?: Date;
};
const projects: {
  name: string;
  grants: [Person, boolean][];
  secrets: SeedSecret[];
}[] = [
  {
    name: "Shop backend",
    grants: [
      ["mari", true],
      ["dev", true],
      ["jaan", true],
    ],
    secrets: [
      {
        kind: "api_key",
        name: "Stripe secret key, live",
        url: "https://dashboard.stripe.com/apikeys",
        fields: { value: "sk_live_51Hx9demoK3yR0tat3Me7" },
      },
      {
        kind: "login",
        name: "Postgres production",
        url: "https://console.hetzner.com",
        username: "shop_owner",
        fields: {
          password: "v8Lq-2mZ_pR7xKc9wE4n",
          notes: "Read replica uses the same user.",
        },
      },
      {
        kind: "env",
        name: "Backend .env, production",
        fields: {
          content:
            "DATABASE_URL=postgres://shop_owner:v8Lq-2mZ_pR7xKc9wE4n@db.internal:5432/shop\nSTRIPE_KEY=sk_live_51Hx9demoK3yR0tat3Me7\nRESEND_API_KEY=re_demo_8f2k1\nSESSION_SECRET=4b1d0c9e7a",
        },
      },
      {
        kind: "login",
        name: "AWS root",
        url: "https://console.aws.amazon.com",
        username: "aws@acme.test",
        fields: {
          password: "Tq7.Nw2-Lp9_Rx4.Vb",
          notes: "MFA device is in the office safe.",
        },
        changed: ago(1),
      },
      {
        kind: "note",
        name: "Courier API contract",
        fields: {
          text: "Account 44812, contract until 2027-06. No credentials in here.",
        },
      },
    ],
  },
  {
    name: "Marketing site",
    grants: [
      ["mari", true],
      ["dev", true],
      ["liis", false],
    ],
    secrets: [
      {
        kind: "login",
        name: "Webflow",
        url: "https://webflow.com/dashboard",
        username: "marketing@acme.test",
        fields: { password: "Wf-29xLm.Qp7_Zr" },
      },
      {
        kind: "login",
        name: "Google Analytics",
        url: "https://analytics.google.com",
        username: "marketing@acme.test",
        fields: { password: "Ga.84kTn-Wq2_Lx" },
      },
      {
        kind: "api_key",
        name: "Mailchimp API key",
        url: "https://mailchimp.com",
        fields: { value: "8c1e5f0a9d2b7e4c-us21" },
      },
    ],
  },
  {
    name: "Mobile app",
    grants: [["mari", true]],
    secrets: [
      {
        kind: "login",
        name: "App Store Connect",
        url: "https://appstoreconnect.apple.com",
        username: "apple@acme.test",
        fields: { password: "As_71pQx-Nm4.Kw" },
      },
      {
        kind: "env",
        name: "Firebase service account",
        fields: {
          content:
            "FIREBASE_PROJECT_ID=acme-mobile\nFIREBASE_CLIENT_EMAIL=push@acme-mobile.iam.gserviceaccount.com\nFIREBASE_PRIVATE_KEY=-----BEGIN PRIVATE KEY-----demo",
        },
      },
    ],
  },
];

const secretIds = new Map<string, string>();
for (const spec of projects) {
  const projectId = randomUUID();
  const { wrapped } = createProjectKey(projectId);
  const row = { id: projectId, wrappedKey: wrapped };
  await db.insert(project).values({
    id: projectId,
    workspaceId: workspace.id,
    name: spec.name,
    wrappedKey: wrapped,
    createdBy: ids.mari,
    createdAt: ago(30),
  });
  for (const [person, canEdit] of spec.grants) {
    await db.insert(projectAccess).values({
      projectId,
      userId: ids[person],
      canEdit,
      grantedBy: ids.mari,
      grantedAt: ago(30),
    });
  }
  for (const item of spec.secrets) {
    const clean = cleanSecret(item);
    const id = randomUUID();
    secretIds.set(item.name, id);
    await db.insert(secret).values({
      id,
      projectId,
      kind: clean.kind,
      name: clean.name,
      url: clean.url,
      username: clean.username,
      sealed: sealFields(row, id, clean.fields),
      createdBy: ids.mari,
      updatedBy: ids.mari,
      createdAt: ago(20),
      updatedAt: item.changed ?? ago(20),
      valueChangedAt: item.changed ?? ago(20),
    });
  }
  if (spec.name === "Shop backend") {
    // Peeter had read access from day 14 to day 2 ago.
    await db.insert(projectAccess).values({
      projectId,
      userId: ids.peeter,
      canEdit: false,
      grantedBy: ids.mari,
      grantedAt: ago(14),
      revokedAt: ago(2),
      revokedBy: ids.mari,
    });
    const log = (
      actor: Person,
      action: typeof activity.$inferInsert.action,
      name: string,
      at: Date,
      subject?: Person,
    ) => ({
      workspaceId: workspace.id,
      projectId,
      secretId: secretIds.get(name) ?? null,
      actorId: ids[actor],
      subjectId: subject ? ids[subject] : null,
      action,
      label: secretIds.has(name) ? name : spec.name,
      ip: "127.0.0.1",
      at,
    });
    await db.insert(activity).values([
      log("mari", "access.grant", spec.name, ago(14), "peeter"),
      log("peeter", "secret.reveal", "Stripe secret key, live", ago(10, 3)),
      log("peeter", "secret.copy", "Stripe secret key, live", ago(10, 2)),
      log("peeter", "secret.copy", "Backend .env, production", ago(6)),
      log("peeter", "secret.reveal", "AWS root", ago(5)),
      log("jaan", "secret.copy", "Postgres production", ago(3)),
      log("mari", "access.revoke", spec.name, ago(2), "peeter"),
      {
        ...log("mari", "person.revoke", spec.name, ago(2), "peeter"),
        projectId: null,
        label: people.peeter.email,
      },
      log("mari", "secret.update", "AWS root", ago(1)),
    ]);
  }
}

await pool.end();
console.info(
  `Seeded workspace ${WORKSPACE}. Password for every user: ${PASSWORD}`,
);
for (const person of Object.values(people))
  console.info(
    `  ${person.email}${person.member ? "" : " (left the workspace)"}`,
  );
