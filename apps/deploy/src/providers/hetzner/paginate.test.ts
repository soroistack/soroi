import { describe, expect, it } from "vitest";
import { createHetznerClient } from "~/providers/hetzner/client";
import { createFakeHetzner } from "~/providers/hetzner/fake/fake-hetzner";
import { fetchAllPages, iteratePages } from "~/providers/hetzner/paginate";
import { listSshKeys } from "~/providers/hetzner/resources/ssh-keys";

describe("pagination", () => {
  it("follows meta.pagination.next_page with per_page 50", async () => {
    const fake = createFakeHetzner({ seed: false });
    for (let index = 0; index < 120; index += 1) {
      fake.state.sshKeys.push({
        id: index + 1,
        name: `key-${index}`,
        fingerprint: `fp-${index}`,
        public_key: `ssh-ed25519 KEY${index}`,
        labels: {},
        created: "2026-10-01T00:00:00Z",
      });
    }
    const client = createHetznerClient({
      token: "test-token",
      fetch: fake.fetch,
    });

    const keys = await listSshKeys(client);

    expect(keys).toHaveLength(120);
    expect(keys.at(-1)?.name).toBe("key-119");
    expect(fake.requests.map((request) => request.query)).toEqual([
      "?page=1&per_page=50",
      "?page=2&per_page=50",
      "?page=3&per_page=50",
    ]);
  });

  it("ignores the Link header and caps per_page at 50", async () => {
    const pages: number[] = [];
    const body = (page: number, next: number | null) => ({
      items: [page],
      meta: { pagination: { page, next_page: next } },
    });
    const items = await fetchAllPages(
      (query) => {
        pages.push(query.per_page);
        return Promise.resolve(
          body(query.page, query.page < 2 ? query.page + 1 : null),
        );
      },
      (page) => page.items,
      { perPage: 500 },
    );
    expect(items).toEqual([1, 2]);
    expect(pages).toEqual([50, 50]);
  });

  it("stops when next_page does not move forward", async () => {
    const seen: number[] = [];
    for await (const page of iteratePages((query) =>
      Promise.resolve({
        meta: { pagination: { page: query.page, next_page: 1 } },
      }),
    )) {
      seen.push(page.meta.pagination.page);
    }
    expect(seen).toEqual([1]);
  });
});
