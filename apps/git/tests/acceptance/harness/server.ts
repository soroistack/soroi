import { spawn, execFile, type ChildProcess } from "node:child_process";
import { mkdirSync, mkdtempSync, openSync, readFileSync, rmSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomBytes } from "node:crypto";
import { promisify } from "node:util";
import pg from "pg";
import { afterAll, beforeAll, inject } from "vitest";
import { client, type Client } from "./api";

const run = promisify(execFile);

export type User = {
  username: string;
  email: string;
  password: string;
  token: string;
  api: Client;
};

export type ServerOptions = {
  // Default true. Off means only the first user can sign up in the browser.
  openSignup?: boolean;
  // Default true: an admin user exists before the tests run. Off for first-user sign-up tests.
  admin?: boolean;
  flags?: string[];
  env?: Record<string, string>;
  // Default true. Off keeps the server on SQLite even with PLAINGIT_TEST_DATABASE_URL_BASE.
  postgres?: boolean;
  // The host of the public URL. Default 127.0.0.1. Suite mode needs a name its cookie domain contains.
  urlHost?: string;
};

export type Server = {
  url: string;
  host: string;
  httpPort: number;
  sshPort: number;
  dataDir: string;
  // The Postgres database of this server, or empty for SQLite in dataDir.
  databaseUrl: string;
  // A scratch folder for clones and work trees. It goes away with the server.
  work: string;
  logFile: string;
  // The first user, an admin. Present unless the server started with admin: false.
  admin: User;
  // anon is a client without a token.
  anon: Client;
  cli(...args: string[]): Promise<string>;
  newUser(prefix?: string): Promise<User>;
  stop(): Promise<void>;
};

export function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const srv = createServer();
    srv.unref();
    srv.on("error", reject);
    srv.listen(0, "127.0.0.1", () => {
      const addr = srv.address();
      srv.close(() => resolve(typeof addr === "object" && addr ? addr.port : 0));
    });
  });
}

function serverEnv(extra: Record<string, string> = {}) {
  const env: Record<string, string> = {};
  for (const [k, v] of Object.entries(process.env)) {
    // A PLAINGIT_* variable from the shell would change the server, like PLAINGIT_OPEN_SIGNUP.
    // SOROI_* would turn on suite mode. Tests pass both in opts.env.
    if (v !== undefined && !k.startsWith("PLAINGIT_") && !k.startsWith("SOROI_")) env[k] = v;
  }
  // The fake https hosts use a self-signed certificate. These standard variables make Go, git and Node trust it.
  const cert = inject("tlsCert");
  env.SSL_CERT_FILE = cert;
  env.GIT_SSL_CAINFO = cert;
  env.NODE_EXTRA_CA_CERTS = cert;
  return { ...env, ...extra };
}

// With PLAINGIT_TEST_DATABASE_URL_BASE (like postgres://postgres@127.0.0.1:5432), each server gets
// its own new database there, dropped when the server stops.
export async function newDatabase(): Promise<{ url: string; drop(): Promise<void> } | null> {
  const base = process.env.PLAINGIT_TEST_DATABASE_URL_BASE;
  if (!base) return null;
  const name = `plaingit_acc_${randomBytes(6).toString("hex")}`;
  const at = (db: string) => {
    const u = new URL(base);
    u.pathname = `/${db}`;
    return u.toString();
  };
  const admin = async (sql: string) => {
    const c = new pg.Client({ connectionString: at("postgres") });
    await c.connect();
    try {
      await c.query(sql);
    } finally {
      await c.end();
    }
  };
  await admin(`CREATE DATABASE ${name}`);
  return { url: at(name), drop: () => admin(`DROP DATABASE IF EXISTS ${name} WITH (FORCE)`) };
}

async function waitHealthy(url: string, proc: ChildProcess, logFile: string) {
  const deadline = Date.now() + 20_000;
  while (Date.now() < deadline) {
    if (proc.exitCode !== null) throw new Error(`server exited with ${proc.exitCode}:\n${readFileSync(logFile, "utf8")}`);
    try {
      const r = await fetch(url + "/health");
      if (r.ok) return;
    } catch {
      // Not listening yet.
    }
    await new Promise((r) => setTimeout(r, 50));
  }
  throw new Error(`server did not become healthy:\n${readFileSync(logFile, "utf8")}`);
}

export async function startServer(opts: ServerOptions = {}): Promise<Server> {
  const bin = inject("plaingitBin");
  const database = opts.postgres === false ? null : await newDatabase();
  const dbFlags = database ? ["--database-url", database.url] : [];
  const base = mkdtempSync(join(tmpdir(), "plaingit-acc-"));
  const dataDir = join(base, "data");
  const work = join(base, "work");
  mkdirSync(dataDir);
  mkdirSync(work);
  const logFile = join(base, "server.log");

  let proc: ChildProcess | undefined;
  let httpPort = 0;
  let sshPort = 0;
  let url = "";
  // A free port can be taken between the check and the start, so a failed start tries new ports.
  for (let attempt = 0; ; attempt++) {
    httpPort = await freePort();
    sshPort = await freePort();
    url = `http://${opts.urlHost ?? "127.0.0.1"}:${httpPort}`;
    const args = ["serve", "--data", dataDir, "--http", `127.0.0.1:${httpPort}`, "--ssh", `127.0.0.1:${sshPort}`, "--url", url];
    if (opts.openSignup !== false) args.push("--open-signup");
    args.push(...dbFlags);
    args.push(...(opts.flags ?? []));
    const log = openSync(logFile, "a");
    proc = spawn(bin, args, { env: serverEnv(opts.env), stdio: ["ignore", log, log] });
    try {
      await waitHealthy(url, proc, logFile);
      break;
    } catch (err) {
      proc.kill("SIGKILL");
      if (attempt >= 2) {
        await database?.drop();
        throw err;
      }
    }
  }

  const cli = async (...args: string[]) => {
    const { stdout } = await run(bin, [...args, "--data", dataDir, ...dbFlags], { env: serverEnv() });
    return stdout.trim();
  };

  let counter = 0;
  const newUser = async (prefix = "user"): Promise<User> => {
    counter++;
    const username = `${prefix}${counter}`;
    const email = `${username}@example.test`;
    const password = `pw-${username}-secret`;
    await cli("user", "create", "--username", username, "--email", email, "--password", password);
    const token = await cli("token", "create", "--username", username, "--name", "acceptance");
    return { username, email, password, token, api: client(url, token) };
  };

  const server: Server = {
    url,
    host: "127.0.0.1",
    httpPort,
    sshPort,
    dataDir,
    databaseUrl: database?.url ?? "",
    work,
    logFile,
    admin: undefined as unknown as User,
    anon: client(url),
    cli,
    newUser,
    stop: async () => {
      const p = proc!;
      if (p.exitCode === null) {
        const exited = new Promise((r) => p.once("exit", r));
        p.kill("SIGTERM");
        const timer = setTimeout(() => p.kill("SIGKILL"), 3000);
        await exited;
        clearTimeout(timer);
      }
      if (!process.env.ACCEPTANCE_KEEP) {
        rmSync(base, { recursive: true, force: true });
        await database?.drop();
      }
    },
  };
  if (opts.admin !== false) {
    try {
      server.admin = await newUser("admin");
    } catch (err) {
      await server.stop();
      throw err;
    }
  }
  return server;
}

// useServer starts one server for the test file and stops it after the last test.
// The returned object is filled in before the first test runs. opts can be a function, for flags that
// point at fakes started in an earlier beforeAll.
export function useServer(opts: ServerOptions | (() => ServerOptions) = {}): Server {
  const holder = {} as Server;
  beforeAll(async () => {
    Object.assign(holder, await startServer(typeof opts === "function" ? opts() : opts));
  });
  afterAll(async () => {
    await holder.stop?.();
  });
  return holder;
}
