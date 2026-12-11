import { randomBytes } from "node:crypto";
import { createAuth, password, pg } from "@soroi/auth";
import { Pool } from "pg";

// Makes a user while sign-up is closed: the owner of a self-hosted suite, which has no e-mail.
// The image runs it as `node .output/create-user.cjs <email>`, so it builds its own auth like release.ts.
// A new user gets a verified e-mail and a random password, printed once. Change it in Account, Security.
const email = process.argv[2];
if (!email) throw new Error("Usage: pnpm user:create <email>");

const pool = new Pool({
  connectionString: process.env.POSTGRES_URL ?? process.env.DATABASE_URL,
});
const auth = createAuth({
  url: process.env.BASE_URL ?? "",
  secret: process.env.AUTH_SECRET ?? "",
  db: pg(pool),
  methods: [password({ verifyEmail: true })],
  email: false,
  workspaces: { roles: ["owner", "admin", "member"] },
});

async function createUser(email: string) {
  const existing = await auth.users.byEmail(email);
  if (existing) {
    console.info(`Exists already: ${existing.email}`);
  } else {
    const secret = randomBytes(18).toString("base64url");
    const user = await auth.users.create({
      email,
      password: secret,
      emailVerified: true,
    });
    console.info(`Created: ${user.email}\nPassword: ${secret}`);
  }
  await pool.end();
}

createUser(email).catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
