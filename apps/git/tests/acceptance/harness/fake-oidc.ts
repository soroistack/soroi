import { createHash } from "node:crypto";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";

export type FakeOIDC = {
  issuer: string;
  clientId: string;
  clientSecret: string;
  // userinfo is what the provider says about the next person who logs in.
  userinfo: Record<string, unknown>;
  // forgeState makes the provider send back a different state, like an attacker would.
  forgeState: boolean;
  close(): Promise<void>;
};

// startFakeOIDC is a minimal OpenID Connect provider. It logs anyone in at once, and it checks the
// client secret and the PKCE verifier like a real provider.
export async function startFakeOIDC(): Promise<FakeOIDC> {
  const challenges = new Map<string, string>();
  let issuer = "";
  const fake: FakeOIDC = {
    issuer: "",
    clientId: "plaingit-client",
    clientSecret: "plaingit-secret",
    userinfo: {},
    forgeState: false,
    close: async () => {},
  };
  const srv = createServer((req, res) => {
    const url = new URL(req.url ?? "/", issuer);
    const json = (status: number, body: unknown) => {
      res.writeHead(status, { "Content-Type": "application/json" });
      res.end(JSON.stringify(body));
    };
    if (url.pathname === "/.well-known/openid-configuration") {
      return json(200, {
        issuer,
        authorization_endpoint: issuer + "/authorize",
        token_endpoint: issuer + "/token",
        userinfo_endpoint: issuer + "/userinfo",
        code_challenge_methods_supported: ["S256"],
      });
    }
    if (url.pathname === "/authorize") {
      const code = "code-" + Math.random().toString(36).slice(2);
      challenges.set(code, url.searchParams.get("code_challenge") ?? "");
      const back = new URL(url.searchParams.get("redirect_uri") ?? "");
      back.searchParams.set("code", code);
      back.searchParams.set("state", fake.forgeState ? "forged" : (url.searchParams.get("state") ?? ""));
      res.writeHead(302, { Location: back.toString() });
      return res.end();
    }
    if (url.pathname === "/token" && req.method === "POST") {
      let body = "";
      req.on("data", (c) => (body += c));
      req.on("end", () => {
        const form = new URLSearchParams(body);
        const basic = Buffer.from((req.headers.authorization ?? "").replace(/^Basic /, ""), "base64").toString();
        const [id, secret] = basic.includes(":") ? basic.split(":").map(decodeURIComponent) : [form.get("client_id"), form.get("client_secret")];
        const code = form.get("code") ?? "";
        const want = challenges.get(code);
        challenges.delete(code);
        const verifier = form.get("code_verifier") ?? "";
        const got = createHash("sha256").update(verifier).digest("base64url");
        if (id !== fake.clientId || secret !== fake.clientSecret || want === undefined || got !== want) {
          return json(400, { error: "invalid_grant" });
        }
        json(200, { access_token: "at-" + code, token_type: "Bearer" });
      });
      return;
    }
    if (url.pathname === "/userinfo") {
      if (!String(req.headers.authorization ?? "").startsWith("Bearer at-")) return json(401, { error: "invalid_token" });
      return json(200, fake.userinfo);
    }
    json(404, { error: "not found" });
  });
  await new Promise<void>((r) => srv.listen(0, "127.0.0.1", r));
  issuer = `http://127.0.0.1:${(srv.address() as AddressInfo).port}`;
  fake.issuer = issuer;
  fake.close = () =>
    new Promise((r) => {
      srv.closeAllConnections();
      srv.close(() => r());
    });
  return fake;
}
