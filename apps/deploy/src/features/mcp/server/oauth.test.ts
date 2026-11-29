import { describe, expect, it } from "vitest";
import {
  clientCredentialsOf,
  pkceChallengeOf,
  redirectUriMatches,
  redirectUriProblem,
} from "~/features/mcp/server/oauth";

describe("OAuth redirect URIs", () => {
  it.each([
    "https://claude.ai/api/mcp/auth_callback",
    "http://localhost:33418/callback",
    "http://127.0.0.1:5000/cb",
    "cursor://anysphere.cursor-retrieval/oauth/callback",
  ])("accepts %s", (uri) => {
    expect(redirectUriProblem(uri)).toBeNull();
  });

  it.each([
    ["http://evil.example/cb", /https/],
    ["javascript:alert(1)", /blocked/],
    ["data:text/html,hi", /blocked/],
    ["https://app.example/cb#frag", /fragment/],
    ["not a url", /not a URL/],
  ])("refuses %s", (uri, problem) => {
    expect(redirectUriProblem(uri)).toMatch(problem);
  });

  it("matches exactly, and loopback with any port", () => {
    const loopback = "http://localhost:33418/callback";
    expect(redirectUriMatches(loopback, loopback)).toBe(true);
    expect(
      redirectUriMatches(loopback, "http://localhost:50000/callback"),
    ).toBe(true);
    expect(redirectUriMatches(loopback, "http://localhost:50000/other")).toBe(
      false,
    );
    expect(
      redirectUriMatches(
        "https://claude.ai/api/mcp/auth_callback",
        "https://claude.ai/api/mcp/auth_callback?x=1",
      ),
    ).toBe(false);
  });
});

describe("PKCE", () => {
  it("computes the RFC 7636 S256 example", () => {
    expect(pkceChallengeOf("dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk")).toBe(
      "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM",
    );
  });
});

describe("client credentials", () => {
  it("reads HTTP Basic with form-encoded parts first", () => {
    const basic = Buffer.from("my%20client:s%3Acret").toString("base64");
    const credentials = clientCredentialsOf(
      new Headers({ authorization: `Basic ${basic}` }),
      new URLSearchParams({ client_id: "ignored" }),
    );
    expect(credentials).toEqual({
      clientId: "my client",
      clientSecret: "s:cret",
    });
  });

  it("falls back to the body", () => {
    expect(
      clientCredentialsOf(
        new Headers(),
        new URLSearchParams({ client_id: "abc" }),
      ),
    ).toEqual({ clientId: "abc", clientSecret: null });
  });
});
