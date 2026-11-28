import { describe, expect, test } from "vitest";
import { toCsv } from "~/features/secrets/server/export-csv";

const login = {
  kind: "login" as const,
  name: "Stripe, live",
  url: "https://dashboard.stripe.com",
  username: "ops@acme.test",
  fields: { password: 'p"w', notes: "line 1\nline 2" },
};
const env = {
  kind: "env" as const,
  name: "API .env",
  url: null,
  username: null,
  fields: { content: "A=1" },
};

describe("toCsv", () => {
  test("1Password rows quote commas, quotes and newlines", () => {
    expect(toCsv("1password", [login]).split("\n").slice(0, 2)).toEqual([
      "Title,Website,Username,Password,Notes",
      '"Stripe, live",https://dashboard.stripe.com,ops@acme.test,"p""w","line 1',
    ]);
  });

  test("Bitwarden puts env files in a secure note", () => {
    const [, row] = toCsv("bitwarden", [env]).split("\n");
    expect(row).toBe(",,note,API .env,A=1,,,,,,");
  });

  test("Bitwarden login rows fill the login columns", () => {
    const row = toCsv("bitwarden", [
      { ...login, fields: { password: "pw" } },
    ]).split("\n")[1];
    expect(row).toBe(
      ',,login,"Stripe, live",,,,https://dashboard.stripe.com,ops@acme.test,pw,',
    );
  });
});
