import { describe, expect, it } from "vitest";
import { createGitlabClient } from "~/providers/gitlab/client";

function urlOf(input: RequestInfo | URL) {
  if (typeof input === "string") return input;
  return input instanceof URL ? input.href : input.url;
}

function bodyOf(init?: RequestInit) {
  return typeof init?.body === "string" ? init.body : null;
}

const config = {
  clientId: "cid",
  clientSecret: "csecret",
  baseUrl: "https://gitlab.example/",
};

function fakeFetch() {
  const calls: {
    method: string;
    url: string;
    body: string | null;
    auth: string;
  }[] = [];
  const fetch: typeof globalThis.fetch = (input, init) => {
    const url = urlOf(input);
    calls.push({
      method: init?.method ?? "GET",
      url: url,
      body: bodyOf(init),
      auth: new Headers(init?.headers).get("authorization") ?? "",
    });
    if (url.endsWith("/oauth/token")) {
      return Promise.resolve(
        Response.json({
          access_token: "glat",
          refresh_token: "glrt-next",
          expires_in: 7200,
        }),
      );
    }
    if (url.includes("/hooks"))
      return Promise.resolve(Response.json({ id: 31 }, { status: 201 }));
    return Promise.resolve(Response.json({}, { status: 404 }));
  };
  return { calls, fetch };
}

describe("GitLab client", () => {
  it("refreshes with the form grant and returns the rotated refresh token", async () => {
    const fake = fakeFetch();
    const client = createGitlabClient({
      config,
      fetch: fake.fetch,
      now: () => 0,
    });
    const fresh = await client.refresh("glrt-old");
    expect(fresh).toMatchObject({
      accessToken: "glat",
      refreshToken: "glrt-next",
    });
    expect(fresh.expiresAt.getTime()).toBe(7_200_000);
    expect(fake.calls[0]?.url).toBe("https://gitlab.example/oauth/token");
    const form = new URLSearchParams(fake.calls[0]?.body ?? "");
    expect(form.get("grant_type")).toBe("refresh_token");
    expect(form.get("refresh_token")).toBe("glrt-old");
  });

  it("adds a push webhook with the app's secret token", async () => {
    const fake = fakeFetch();
    const client = createGitlabClient({ config, fetch: fake.fetch });
    const hook = await client.createProjectHook("glat", {
      projectId: "12",
      url: "https://dokkr.test/api/webhooks/gitlab",
      token: "ogl_secret",
    });
    expect(hook).toEqual({ id: "31" });
    expect(fake.calls[0]).toMatchObject({
      method: "POST",
      url: "https://gitlab.example/api/v4/projects/12/hooks",
      auth: "Bearer glat",
    });
    expect(JSON.parse(fake.calls[0]?.body ?? "{}")).toMatchObject({
      push_events: true,
      token: "ogl_secret",
    });
  });

  it("asks for the api and read_user scopes", () => {
    const client = createGitlabClient({ config, fetch: fakeFetch().fetch });
    const url = new URL(
      client.authorizeUrl({ redirectUri: "https://dokkr.test/cb", state: "s" }),
    );
    expect(url.origin + url.pathname).toBe(
      "https://gitlab.example/oauth/authorize",
    );
    expect(url.searchParams.get("scope")).toBe("api read_user");
    expect(url.searchParams.get("state")).toBe("s");
  });
});
