import { createVerify, generateKeyPairSync } from "node:crypto";
import { blake2b } from "@noble/hashes/blake2.js";
import nacl from "tweetnacl";
import { describe, expect, it } from "vitest";
import { createAppJwt } from "~/providers/github/app-jwt";
import { createGithubClient } from "~/providers/github/client";
import {
  signGithubPayload,
  verifyGithubSignature,
} from "~/providers/github/webhook-signature";

function urlOf(input: RequestInfo | URL) {
  if (typeof input === "string") return input;
  return input instanceof URL ? input.href : input.url;
}

function bodyOf(init?: RequestInit) {
  return typeof init?.body === "string" ? init.body : null;
}

const { privateKey, publicKey } = generateKeyPairSync("rsa", {
  modulusLength: 2048,
  privateKeyEncoding: { type: "pkcs8", format: "pem" },
  publicKeyEncoding: { type: "spki", format: "pem" },
});

describe("GitHub webhook signature", () => {
  const body = JSON.stringify({ ref: "refs/heads/main" });

  it("accepts the HMAC of the raw body", () => {
    const signature = signGithubPayload(body, "s3cret");
    expect(
      verifyGithubSignature({ rawBody: body, signature, secret: "s3cret" }),
    ).toBe(true);
  });

  it("refuses a wrong secret, a changed body, a missing or malformed header", () => {
    const signature = signGithubPayload(body, "s3cret");
    expect(
      verifyGithubSignature({ rawBody: body, signature, secret: "other" }),
    ).toBe(false);
    expect(
      verifyGithubSignature({
        rawBody: `${body} `,
        signature,
        secret: "s3cret",
      }),
    ).toBe(false);
    expect(
      verifyGithubSignature({
        rawBody: body,
        signature: null,
        secret: "s3cret",
      }),
    ).toBe(false);
    expect(
      verifyGithubSignature({
        rawBody: body,
        signature: "sha1=abc",
        secret: "s3cret",
      }),
    ).toBe(false);
    expect(
      verifyGithubSignature({
        rawBody: body,
        signature: "sha256=zz",
        secret: "s3cret",
      }),
    ).toBe(false);
  });

  it("refuses everything without a secret", () => {
    const signature = signGithubPayload(body, "");
    expect(
      verifyGithubSignature({ rawBody: body, signature, secret: "" }),
    ).toBe(false);
  });
});

describe("GitHub App JWT", () => {
  it("is RS256, signed by the app key, issued by the app, valid under 10 minutes", () => {
    const jwt = createAppJwt({
      appId: "123",
      privateKey,
      nowMs: 1_700_000_000_000,
    });
    const [header, payload, signature] = jwt.split(".");
    if (!header || !payload || !signature) throw new Error("Not a JWT.");
    expect(JSON.parse(Buffer.from(header, "base64url").toString())).toEqual({
      alg: "RS256",
      typ: "JWT",
    });
    const claims = JSON.parse(Buffer.from(payload, "base64url").toString()) as {
      iat: number;
      exp: number;
      iss: string;
    };
    expect(claims.iss).toBe("123");
    expect(claims.exp - claims.iat).toBeLessThanOrEqual(600);
    const verifier = createVerify("RSA-SHA256");
    verifier.update(`${header}.${payload}`);
    expect(
      verifier.verify(publicKey, Buffer.from(signature, "base64url")),
    ).toBe(true);
  });

  it("accepts a PEM with escaped line breaks from an env file", () => {
    const escaped = privateKey.replaceAll("\n", "\\n");
    expect(() =>
      createAppJwt({ appId: "1", privateKey: escaped, nowMs: 0 }),
    ).not.toThrow();
  });
});

describe("GitHub client", () => {
  const repoKeys = nacl.box.keyPair();

  function fakeFetch() {
    const calls: {
      method: string;
      url: string;
      auth: string;
      body: unknown;
    }[] = [];
    const fetch: typeof globalThis.fetch = (input, init) => {
      const url = urlOf(input);
      const headers = new Headers(init?.headers);
      calls.push({
        method: init?.method ?? "GET",
        url: url,
        auth: headers.get("authorization") ?? "",
        body: bodyOf(init) ? (JSON.parse(bodyOf(init) ?? "") as unknown) : null,
      });
      if (url.endsWith("/access_tokens")) {
        return Promise.resolve(
          Response.json({
            token: "ghs_minted",
            expires_at: "2026-10-30T12:00:00Z",
          }),
        );
      }
      if (url.includes("/statuses/"))
        return Promise.resolve(Response.json({}, { status: 201 }));
      if (url.endsWith("/actions/secrets/public-key")) {
        return Promise.resolve(
          Response.json({
            key_id: "568250167242549743",
            key: Buffer.from(repoKeys.publicKey).toString("base64"),
          }),
        );
      }
      if (url.includes("/actions/secrets/"))
        return Promise.resolve(new Response(null, { status: 201 }));
      return Promise.resolve(
        Response.json({ message: "Not Found" }, { status: 404 }),
      );
    };
    return { calls, fetch };
  }

  const config = {
    appId: "123",
    privateKey,
    slug: "dokkr-dev",
    clientId: "",
    clientSecret: "",
  };

  it("mints read-only installation tokens for one repository with the app JWT", async () => {
    const fake = fakeFetch();
    const client = createGithubClient({ config, fetch: fake.fetch });
    const minted = await client.createInstallationToken("77", {
      repositoryIds: [5],
      readOnly: true,
    });
    expect(minted.token).toBe("ghs_minted");
    expect(fake.calls[0]).toMatchObject({
      method: "POST",
      url: "https://api.github.com/app/installations/77/access_tokens",
      body: { repository_ids: [5], permissions: { contents: "read" } },
    });
    expect(fake.calls[0]?.auth).toMatch(/^Bearer ey/);
  });

  it("posts commit statuses with the installation token", async () => {
    const fake = fakeFetch();
    const client = createGithubClient({ config, fetch: fake.fetch });
    await client.createCommitStatus("ghs_minted", {
      fullName: "acme/web",
      sha: "a".repeat(40),
      state: "success",
      description: "Live",
      targetUrl: "https://dokkr.test/apps/1",
      context: "dokkr/deploy",
    });
    expect(fake.calls[0]).toMatchObject({
      method: "POST",
      url: `https://api.github.com/repos/acme/web/statuses/${"a".repeat(40)}`,
      auth: "Bearer ghs_minted",
      body: { state: "success", context: "dokkr/deploy" },
    });
  });

  it("saves an Actions secret that only the repository's key opens", async () => {
    const fake = fakeFetch();
    const client = createGithubClient({ config, fetch: fake.fetch });
    await client.createInstallationToken("77", {
      repositoryIds: [5],
      secretsWrite: true,
    });
    await client.setActionsSecret("ghs_minted", {
      fullName: "acme/web",
      name: "DOKKR_DEPLOY_TOKEN_WEB",
      value: "odp_secret",
    });
    expect(fake.calls[0]?.body).toEqual({
      repository_ids: [5],
      permissions: { secrets: "write" },
    });
    const put = fake.calls[2];
    expect(put).toMatchObject({
      method: "PUT",
      url: "https://api.github.com/repos/acme/web/actions/secrets/DOKKR_DEPLOY_TOKEN_WEB",
      auth: "Bearer ghs_minted",
      body: { key_id: "568250167242549743" },
    });
    const { encrypted_value } = (put?.body ?? {}) as {
      encrypted_value: string;
    };
    const sealed = Buffer.from(encrypted_value, "base64");
    expect(sealed.includes(Buffer.from("odp_secret"))).toBe(false);
    const ephemeral = sealed.subarray(0, nacl.box.publicKeyLength);
    const nonce = blake2b(Buffer.concat([ephemeral, repoKeys.publicKey]), {
      dkLen: nacl.box.nonceLength,
    });
    const opened = nacl.box.open(
      sealed.subarray(nacl.box.publicKeyLength),
      nonce,
      ephemeral,
      repoKeys.secretKey,
    );
    expect(opened && Buffer.from(opened).toString()).toBe("odp_secret");
  });

  it("reports only the status code of a failed call, never the body", async () => {
    const fake = fakeFetch();
    const client = createGithubClient({ config, fetch: fake.fetch });
    await expect(client.getInstallation("9")).rejects.toThrow(
      "GitHub GET /app/installations/9 failed with 404.",
    );
  });

  it("builds the install URL with the state", () => {
    const client = createGithubClient({ config, fetch: fakeFetch().fetch });
    expect(client.installUrl("abc.def")).toBe(
      "https://github.com/apps/dokkr-dev/installations/new?state=abc.def",
    );
  });
});
