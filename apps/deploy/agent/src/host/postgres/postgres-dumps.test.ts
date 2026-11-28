import { describe, expect, it } from "vitest";
import { hostCommandSchema } from "~/features/apps/host-protocol";

import { createHostTestContext } from "../host-test-context";
import { uploadPostgresDumps } from "./postgres-dumps";

const PASSPHRASE = "correct-horse-battery-staple-42";
const SHOP_URL =
  "https://dokkr-backups.fsn1.your-objectstorage.com/postgres/s1/shop/2026-11-10.dump.gpg?X-Amz-Signature=shopsig";
const BLOG_URL =
  "https://dokkr-backups.fsn1.your-objectstorage.com/postgres/s1/blog/2026-11-10.dump.gpg?X-Amz-Signature=blogsig";

function command() {
  const parsed = hostCommandSchema.parse({
    type: "uploadPostgresDumps",
    instanceId: "0b6c8f4e-2222-4333-8444-555566667777",
    dumps: [
      { database: "shop", url: SHOP_URL },
      { database: "blog", url: BLOG_URL },
    ],
    passphrase: PASSPHRASE,
  });
  if (parsed.type !== "uploadPostgresDumps") throw new Error("Wrong type.");
  return parsed;
}

describe("uploadPostgresDumps", () => {
  it("dumps, encrypts and uploads each database, then deletes every copy", async () => {
    const host = createHostTestContext();
    const output = await uploadPostgresDumps(host.ctx, command());

    expect(output).toEqual({
      kind: "postgresDumps",
      dumps: [
        { database: "shop", ok: true, sizeBytes: 1234, error: null },
        { database: "blog", ok: true, sizeBytes: 1234, error: null },
      ],
    });
    const dir = "/var/lib/dokkr-agent/builds/b-1";
    expect(host.lines().slice(0, 4)).toEqual([
      "docker exec --user postgres dokkr-postgres pg_dump --format=custom --file /tmp/dokkr-dump-shop.dump --dbname shop",
      `docker cp dokkr-postgres:/tmp/dokkr-dump-shop.dump ${dir}/shop.dump`,
      `gpg --batch --yes --quiet --pinentry-mode loopback --passphrase-fd 0 --symmetric --cipher-algo AES256 --output ${dir}/shop.dump.gpg ${dir}/shop.dump`,
      "docker exec dokkr-postgres rm -f /tmp/dokkr-dump-shop.dump",
    ]);
    expect(host.uploaded).toEqual([
      { url: SHOP_URL, path: `${dir}/shop.dump.gpg` },
      { url: BLOG_URL, path: `${dir}/blog.dump.gpg` },
    ]);
    // The passphrase reaches gpg on stdin only.
    const gpg = host.calls.find((call) => call.command === "gpg");
    expect(gpg?.input).toBe(`${PASSPHRASE}\n`);
    expect(host.lines().join("\n")).not.toContain(PASSPHRASE);
    expect(host.removed).toEqual(
      expect.arrayContaining([
        `${dir}/shop.dump`,
        `${dir}/shop.dump.gpg`,
        `${dir}/blog.dump`,
        `${dir}/blog.dump.gpg`,
        dir,
      ]),
    );
  });

  it("reports a failed database and goes on, without the URL or passphrase in the error", async () => {
    const host = createHostTestContext({
      uploads: [403, 200],
      respond: (call) =>
        call.args.includes("blog") && call.args.includes("pg_dump")
          ? { code: 1, stderr: `pg_dump failed near ${PASSPHRASE}` }
          : undefined,
    });
    const output = await uploadPostgresDumps(host.ctx, command());

    expect(output.kind === "postgresDumps" && output.dumps).toEqual([
      {
        database: "shop",
        ok: false,
        sizeBytes: 0,
        error: "The upload answered 403.",
      },
      {
        database: "blog",
        ok: false,
        sizeBytes: 0,
        error: expect.stringContaining("[redacted]") as string,
      },
    ]);
    const errors = JSON.stringify(output);
    expect(errors).not.toContain(PASSPHRASE);
    expect(errors).not.toContain("sig");
  });
});
