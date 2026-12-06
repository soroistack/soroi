import { describe, expect, it } from "vitest";
import {
  blankItem,
  mainSecret,
  matchesQuery,
  newFieldId,
  normalizeItem,
  siteOf,
  valueChanged,
} from "~/features/items/item";
import { mergeItems } from "~/features/items/merge";

const login = (patch: object) => ({
  ...blankItem("login"),
  name: "GitHub",
  username: "kaarel",
  ...patch,
});
const pw = (value: string) => [
  { id: "password", label: "Password", type: "secret" as const, value },
];

describe("items", () => {
  it("searches name, user, site and tags", () => {
    const item = login({
      urls: ["https://www.github.com/login"],
      tags: ["work"],
    });
    expect(matchesQuery(item, "git")).toBe(true);
    expect(matchesQuery(item, "github.com work")).toBe(true);
    expect(matchesQuery(item, "gitlab")).toBe(false);
    expect(siteOf("www.example.org/x")).toBe("example.org");
  });

  it("keeps unknown keys", () => {
    const item = normalizeItem({ name: "x", future: { a: 1 } } as never);
    expect((item as Record<string, unknown>).future).toEqual({ a: 1 });
    expect(item.fields).toEqual([]);
  });

  it("finds the main secret and value changes", () => {
    const a = login({ fields: pw("one") });
    expect(mainSecret(a)?.value).toBe("one");
    expect(valueChanged(a, { ...a, name: "New" })).toBe(false);
    expect(valueChanged(a, login({ fields: pw("two") }))).toBe(true);
    expect(valueChanged(null, a)).toBe(true);
    expect(newFieldId(a.fields, "Password")).toBe("password_2");
  });
});

describe("merge", () => {
  const base = login({ fields: pw("old"), notes: "" });
  it("takes each side's own changes", () => {
    const local = {
      data: { ...base, name: "GitHub work" },
      updatedAt: "2026-12-06T10:00:00Z",
    };
    const remote = {
      data: { ...base, fields: pw("new") },
      updatedAt: "2026-12-06T11:00:00Z",
    };
    const merged = mergeItems(base, local, remote);
    expect(merged.name).toBe("GitHub work");
    expect(merged.fields).toEqual(pw("new"));
  });

  it("lets the newer side win a field both changed", () => {
    const local = {
      data: { ...base, fields: pw("phone") },
      updatedAt: "2026-12-06T12:00:00Z",
    };
    const remote = {
      data: { ...base, fields: pw("web") },
      updatedAt: "2026-12-06T11:00:00Z",
    };
    expect(mergeItems(base, local, remote).fields).toEqual(pw("phone"));
    expect(
      mergeItems(base, { ...local, updatedAt: "2026-12-06T10:00:00Z" }, remote)
        .fields,
    ).toEqual(pw("web"));
  });

  it("keeps fields added on both sides and drops one deleted on one side", () => {
    const withOtp = [
      ...pw("old"),
      {
        id: "totp",
        label: "Code",
        type: "totp" as const,
        value: "otpauth://x",
      },
    ];
    const b = login({ fields: withOtp });
    const local = {
      data: {
        ...b,
        fields: [
          ...withOtp,
          { id: "pin", label: "PIN", type: "secret" as const, value: "1" },
        ],
      },
      updatedAt: "2026-12-06T10:00:00Z",
    };
    const remote = {
      data: { ...b, fields: pw("old") },
      updatedAt: "2026-12-06T11:00:00Z",
    };
    expect(mergeItems(b, local, remote).fields.map((f) => f.id)).toEqual([
      "password",
      "pin",
    ]);
  });

  it("keeps unknown keys from both", () => {
    const local = {
      data: { ...base, a: 1 },
      updatedAt: "2026-12-06T10:00:00Z",
    };
    const remote = {
      data: { ...base, b: 2 },
      updatedAt: "2026-12-06T11:00:00Z",
    };
    const merged = mergeItems(base, local, remote) as Record<string, unknown>;
    expect(merged.a).toBe(1);
    expect(merged.b).toBe(2);
  });
});
