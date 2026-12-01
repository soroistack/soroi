import { auth } from "~/platform/auth";
import { pool } from "~/platform/db";

// Makes a user while sign-up is closed, e.g. the owner. They sign in with Google.
const email = process.argv[2];
if (!email) throw new Error("Usage: pnpm user:create <email>");
const existing = await auth.users.byEmail(email);
const user = existing ?? (await auth.users.create({ email }));
console.info(`${existing ? "Exists already" : "Created"}: ${user.email}`);
await pool.end();
