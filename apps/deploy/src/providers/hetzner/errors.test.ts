import { describe, expect, it } from "vitest";
import { createHetznerClient } from "~/providers/hetzner/client";
import {
  catchNotFound,
  createHetznerError,
  failureFromResponse,
  hasHetznerCode,
  isHetznerError,
} from "~/providers/hetzner/errors";
import { createFakeHetzner } from "~/providers/hetzner/fake/fake-hetzner";
import { getServer } from "~/providers/hetzner/resources/servers";

const SECRET = "orbit-test-token-7c1f0a";

describe("error mapping", () => {
  it("maps a Hetzner error body to a typed failure with field errors", () => {
    const failure = failureFromResponse({
      status: 422,
      method: "post",
      path: "/servers",
      body: {
        error: {
          code: "invalid_input",
          message: "invalid input in field 'name': is too long",
          details: { fields: [{ name: "name", messages: ["is too long"] }] },
        },
      },
    });
    expect(failure).toMatchObject({
      kind: "api",
      status: 422,
      code: "invalid_input",
      fields: [{ name: "name", messages: ["is too long"] }],
    });
  });

  it.each([
    ["not_found", 404],
    ["uniqueness_error", 409],
    ["resource_limit_exceeded", 403],
    ["rate_limit_exceeded", 429],
    ["conflict", 409],
    ["locked", 423],
    ["server_error", 500],
    ["unavailable", 503],
  ] as const)("knows the %s code", (code, status) => {
    const failure = failureFromResponse({
      status,
      method: "get",
      path: "/servers",
      body: { error: { code, message: "x", details: null } },
    });
    expect(failure).toMatchObject({ kind: "api", code, hetznerCode: code });
  });

  it("keeps unknown codes and non-JSON bodies as code unknown", () => {
    expect(
      failureFromResponse({
        status: 418,
        method: "get",
        path: "/x",
        body: { error: { code: "teapot", message: "short and stout" } },
      }),
    ).toMatchObject({ code: "unknown", hetznerCode: "teapot" });
    expect(
      failureFromResponse({
        status: 502,
        method: "get",
        path: "/x",
        body: null,
      }),
    ).toMatchObject({ code: "unknown", message: "HTTP 502" });
  });

  it("creates a plain Error with a typed cause", () => {
    const error = createHetznerError({
      kind: "network",
      message: "socket hang up",
      method: "get",
      path: "/servers",
    });
    expect(error).toBeInstanceOf(Error);
    expect(isHetznerError(error)).toBe(true);
    expect(isHetznerError(new Error("other"))).toBe(false);
    expect(error.message).toBe(
      "Hetzner API request failed on GET /servers: socket hang up",
    );
  });

  it("throws not_found from the client and returns null from get calls", async () => {
    const fake = createFakeHetzner({ seed: false });
    const client = createHetznerClient({ token: SECRET, fetch: fake.fetch });
    await expect(
      client.get("/servers/{id}", { path: { id: 999 } }),
    ).rejects.toSatisfy((error) => hasHetznerCode(error, "not_found"));
    expect(await getServer(client, 999)).toBeNull();
    await expect(
      catchNotFound(() => Promise.reject(new Error("boom"))),
    ).rejects.toThrow("boom");
  });

  it("answers /datacenters with 410 deprecated_api_endpoint", async () => {
    const fake = createFakeHetzner();
    const response = await fake.fetch(
      "https://api.hetzner.cloud/v1/datacenters",
      {
        headers: { Authorization: `Bearer ${SECRET}` },
      },
    );
    expect(response.status).toBe(410);
  });
});

describe("token safety", () => {
  function collectText(error: unknown) {
    if (!(error instanceof Error)) return String(error);
    return [error.message, error.stack ?? "", JSON.stringify(error.cause)].join(
      "\n",
    );
  }

  it("never puts the token into thrown errors", async () => {
    const failures: unknown[] = [];

    const unauthorized = createHetznerClient({
      token: SECRET,
      fetch: createFakeHetzner({ token: "a-different-token" }).fetch,
    });
    await unauthorized
      .get("/servers")
      .catch((error: unknown) => failures.push(error));

    // A broken network layer that echoes the request headers into its message.
    const echoing = createHetznerClient({
      token: SECRET,
      fetch: (_input, init) =>
        Promise.reject(
          new Error(`connect failed: ${JSON.stringify(init?.headers)}`),
        ),
    });
    await echoing
      .get("/servers")
      .catch((error: unknown) => failures.push(error));

    // An API error message that contains the token.
    const reflecting = createHetznerClient({
      token: SECRET,
      fetch: () =>
        Promise.resolve(
          new Response(
            JSON.stringify({
              error: { code: "invalid_input", message: `bad token ${SECRET}` },
            }),
            { status: 422 },
          ),
        ),
    });
    await reflecting
      .get("/servers")
      .catch((error: unknown) => failures.push(error));

    expect(failures).toHaveLength(3);
    for (const failure of failures) {
      expect(isHetznerError(failure)).toBe(true);
      expect(collectText(failure)).not.toContain(SECRET);
    }
    expect(collectText(failures[0])).toContain("unauthorized");
    expect(collectText(failures[1])).toContain("[redacted]");
  });

  it("does not expose the token on the client object", () => {
    const client = createHetznerClient({ token: SECRET });
    expect(JSON.stringify(client)).not.toContain(SECRET);
    expect(Object.values(client).map(String).join("\n")).not.toContain(SECRET);
  });
});
