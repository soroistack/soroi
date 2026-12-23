import { expect, test } from "vitest";
import { describeActivity } from "~/features/activity/describe-activity";

const base = {
  label: "Stripe",
  projectName: "Shop",
  subjectName: null,
  subjectEmail: "ann@acme.test",
};

test("names the vault and the person", () => {
  expect(describeActivity({ ...base, action: "item.copy" })).toBe(
    "copied an item in Shop",
  );
  expect(describeActivity({ ...base, action: "access.revoke" })).toBe(
    "ended the access of ann@acme.test to Shop",
  );
});

test("falls back when the person's account is gone", () => {
  expect(
    describeActivity({ ...base, subjectEmail: null, action: "person.revoke" }),
  ).toBe("revoked all access of Deleted account");
});
