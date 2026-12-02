import { mkdir, mkdtemp, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { findSqliteFiles } from "./host-context";

describe("findSqliteFiles", () => {
  let root = "";

  beforeAll(async () => {
    root = await mkdtemp(join(tmpdir(), "dokkr-sqlite-scan-"));
    await mkdir(join(root, "db"));
    await mkdir(join(root, "repos/site.git/objects"), { recursive: true });
    const db = new DatabaseSync(join(root, "db/errors"));
    db.exec("PRAGMA journal_mode = WAL");
    db.exec("CREATE TABLE event (id INTEGER PRIMARY KEY, body TEXT)");
    db.exec("INSERT INTO event (body) VALUES ('boom')");
    db.close();
    await writeFile(
      join(root, "repos/site.git/HEAD"),
      "ref: refs/heads/main\n",
    );
    await writeFile(
      join(root, "notes.db"),
      "not a database, just text ".repeat(10),
    );
    await writeFile(join(root, "empty.sqlite"), "");
    await symlink(join(root, "db/errors"), join(root, "link.db"));
  });

  afterAll(async () => {
    await rm(root, { recursive: true, force: true });
  });

  it("finds databases by their header, whatever their name, and skips links", async () => {
    const found = await findSqliteFiles(root);
    expect(found.map((file) => file.path)).toEqual(["db/errors"]);
    expect(found[0]?.sizeBytes).toBeGreaterThan(0);
  });
});
