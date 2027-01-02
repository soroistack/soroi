import type { Sender } from "~/features/members/server/test-people";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import * as dns from "~/features/domains/server/dns";
import {
  addDomain,
  checkDomain,
  isConfirmedDomain,
  removeDomain,
} from "~/features/domains/server/service";
import { dropSender, makeSender } from "~/features/members/server/test-people";
import { db, pool } from "~/platform/db";

let shop: Sender;
let thief: Sender;

beforeAll(async () => {
  shop = await makeSender();
  thief = await makeSender();
});

afterAll(async () => {
  await dropSender(shop);
  await dropSender(thief);
  await pool.end();
});

// SES confirms a domain for the whole AWS account, so the TXT record decides who owns it.
it("gives a domain only to the workspace whose TXT record is in the DNS", async () => {
  const theirs = await addDomain(db, thief.owner, shop.domainName);
  const records = vi.spyOn(dns, "readOwnRecords");

  records.mockResolvedValue({
    proofFound: false,
    dmarcFound: false,
    spfFound: false,
  });
  const unproven = await checkDomain(db, thief.owner, theirs.id);
  expect(unproven.confirmedAt).toBeNull();

  records.mockResolvedValue({
    proofFound: true,
    dmarcFound: false,
    spfFound: false,
  });
  await expect(checkDomain(db, thief.owner, theirs.id)).rejects.toThrow(
    "Another workspace",
  );
  expect(await isConfirmedDomain(db, shop.workspaceId, shop.domainName)).toBe(
    true,
  );

  // The domain was sold: the old record is gone, the new one is there.
  records
    .mockResolvedValueOnce({
      proofFound: true,
      dmarcFound: false,
      spfFound: false,
    })
    .mockResolvedValueOnce({
      proofFound: false,
      dmarcFound: false,
      spfFound: false,
    });
  const moved = await checkDomain(db, thief.owner, theirs.id);
  expect(moved.confirmedAt).not.toBeNull();
  expect(await isConfirmedDomain(db, shop.workspaceId, shop.domainName)).toBe(
    false,
  );
  records.mockRestore();
});

it("finds the SPF record only when its TXT record is in the DNS", async () => {
  const added = await addDomain(db, shop.owner, "tamm.test");
  const records = vi.spyOn(dns, "readOwnRecords");
  records.mockResolvedValue({
    proofFound: true,
    dmarcFound: false,
    spfFound: false,
  });
  const onlyMx = await checkDomain(db, shop.owner, added.id);
  const state = (type: string) =>
    onlyMx.records.find(
      (record) => record.type === type && record.name === "bounce.tamm.test",
    )?.state;
  expect(state("MX")).toBe("found");
  expect(state("TXT")).toBe("pending");
  expect(onlyMx.confirmedAt).not.toBeNull();
  records.mockRestore();
});

it("lets only owners and admins change domains", async () => {
  const member = { ...shop.owner, isAdmin: false };
  await expect(addDomain(db, member, "kask.test")).rejects.toThrow("admin");
  const own = await addDomain(db, shop.owner, "https://kask.test").catch(
    (error: Error) => error.message,
  );
  expect(own).toContain("Give a domain");
  const added = await addDomain(db, shop.owner, "Kask.test.");
  await expect(removeDomain(db, thief.owner, added.id)).rejects.toThrow(
    "No such domain",
  );
});
