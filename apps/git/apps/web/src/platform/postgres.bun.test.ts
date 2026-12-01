import { afterEach, expect, test } from "bun:test";
import { postgresClient } from "~/platform/postgres";

const saved = process.env.PGDATABASE;
afterEach(() => {
  if (saved === undefined) delete process.env.PGDATABASE;
  else process.env.PGDATABASE = saved;
});

test("the database of the URL wins over PGDATABASE", async () => {
  process.env.PGDATABASE = "git";
  const client = postgresClient("postgres://soroi_git:pw@db:5432/account", 1);
  expect(client.options.database).toBe("account");
  await client.close();
});

test("a URL without a database keeps the default", async () => {
  process.env.PGDATABASE = "git";
  const client = postgresClient("postgres://soroi_git:pw@db:5432", 1);
  expect(client.options.database).toBe("git");
  await client.close();
});
