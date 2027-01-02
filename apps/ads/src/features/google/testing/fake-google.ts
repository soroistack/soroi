import { createHash, randomUUID } from "node:crypto";
import { createServer } from "node:http";
import type { IncomingMessage } from "node:http";
import { addDays, todayIn } from "~/features/clock/days";

const ADS_SCOPE = "https://www.googleapis.com/auth/adwords";
const ZONE = "Europe/Tallinn";

const customer = (id: string, descriptiveName: string, manager = false) => ({
  id,
  descriptiveName,
  currencyCode: "EUR",
  timeZone: ZONE,
  manager,
  status: "ENABLED",
});

const SHOP = customer("1112223333", "Tyre shop");
const MANAGER = customer("4445556666", "Agency", true);
const CLIENT = customer("7778889999", "Bike shop");

const campaigns = [
  {
    campaign: {
      id: "501",
      name: "Winter tyres",
      status: "ENABLED",
      advertisingChannelType: "SEARCH",
      startDateTime: "2026-10-01 00:00:00",
    },
    campaignBudget: { amountMicros: "20000000" },
  },
  {
    campaign: {
      id: "502",
      name: "Tyre hotel",
      status: "PAUSED",
      advertisingChannelType: "PERFORMANCE_MAX",
      startDateTime: "2026-09-01 00:00:00",
    },
    campaignBudget: { amountMicros: "12500000" },
  },
  {
    campaign: {
      id: "503",
      name: "Old campaign",
      status: "REMOVED",
      advertisingChannelType: "SMART",
      startDateTime: "2026-08-01 00:00:00",
    },
    campaignBudget: { amountMicros: "5000000" },
  },
];

function rowsFor(query: string, customerId: string) {
  if (query.includes("FROM customer_client"))
    return [{ customerClient: CLIENT }];
  if (query.includes("FROM customer"))
    return [{ customer: customerId === MANAGER.id ? MANAGER : SHOP }];
  if (query.includes("FROM ad_group_ad")) {
    return query.includes("campaign.id = 501")
      ? [
          {
            adGroupAd: {
              ad: {
                id: "9001",
                finalUrls: ["https://shop.example/winter"],
                responsiveSearchAd: {
                  headlines: [
                    { text: "Winter tyres fitted today" },
                    { text: "We come to you" },
                  ],
                  descriptions: [{ text: "Book a time online." }],
                },
              },
            },
          },
        ]
      : [];
  }
  if (!query.includes("segments.date")) return campaigns;
  const [, from = "", to = ""] =
    /BETWEEN '([\d-]+)' AND '([\d-]+)'/.exec(query) ?? [];
  const today = todayIn(ZONE);
  const rows = [];
  for (let day = from; day <= to && day <= today; day = addDays(day, 1)) {
    for (const [id, costMicros] of [
      ["501", "12340000"],
      ["503", "1000000"],
    ]) {
      rows.push({
        campaign: { id },
        segments: { date: day },
        metrics: {
          costMicros,
          impressions: "400",
          clicks: "25",
          conversions: 1.5,
        },
      });
    }
  }
  return rows;
}

async function readBody(request: IncomingMessage) {
  let body = "";
  for await (const chunk of request) body += String(chunk);
  return body;
}

export async function startFakeGoogle(port: number) {
  const challenges = new Map<string, { challenge: string; uri: string }>();
  const refreshTokens = new Set<string>();
  const accessTokens = new Set<string>();
  const searches: { query: string; loginCustomerId: string | undefined }[] = [];
  let refusal: string | null = null;

  async function answer(
    request: IncomingMessage,
  ): Promise<{ status: number; body?: unknown; location?: string }> {
    const url = new URL(request.url ?? "/", "http://fake");
    const query = url.searchParams;
    if (url.pathname === "/o/oauth2/v2/auth") {
      const code = randomUUID();
      const uri = query.get("redirect_uri") ?? "";
      challenges.set(code, {
        challenge: query.get("code_challenge") ?? "",
        uri,
      });
      const back = new URLSearchParams({
        code,
        state: query.get("state") ?? "",
      });
      return { status: 302, location: `${uri}?${back}` };
    }
    if (url.pathname === "/token") {
      const form = new URLSearchParams(await readBody(request));
      const access = randomUUID();
      if (form.get("grant_type") === "refresh_token") {
        if (!refreshTokens.has(form.get("refresh_token") ?? ""))
          return { status: 400, body: { error: "invalid_grant" } };
        accessTokens.add(access);
        return {
          status: 200,
          body: { access_token: access, expires_in: 3599 },
        };
      }
      const asked = challenges.get(form.get("code") ?? "");
      const verifier = createHash("sha256")
        .update(form.get("code_verifier") ?? "")
        .digest("base64url");
      if (
        asked?.challenge !== verifier ||
        asked.uri !== form.get("redirect_uri")
      )
        return { status: 400, body: { error: "invalid_grant" } };
      const refresh = randomUUID();
      refreshTokens.add(refresh);
      const claims = Buffer.from(
        JSON.stringify({ email: "mari.tamm@gmail.example" }),
      ).toString("base64url");
      return {
        status: 200,
        body: {
          access_token: access,
          refresh_token: refresh,
          scope: `openid ${ADS_SCOPE}`,
          id_token: `e30.${claims}.fake`,
        },
      };
    }
    if (url.pathname === "/revoke") {
      const form = new URLSearchParams(await readBody(request));
      refreshTokens.delete(form.get("token") ?? "");
      return { status: 200, body: {} };
    }
    const bearer = request.headers.authorization?.replace("Bearer ", "") ?? "";
    if (!accessTokens.has(bearer))
      return { status: 401, body: { error: { status: "UNAUTHENTICATED" } } };
    if (refusal)
      return {
        status: 403,
        body: {
          error: {
            code: 403,
            status: "PERMISSION_DENIED",
            details: [
              { errors: [{ errorCode: { authorizationError: refusal } }] },
            ],
          },
        },
      };
    if (url.pathname.endsWith("/customers:listAccessibleCustomers"))
      return {
        status: 200,
        body: {
          resourceNames: [`customers/${SHOP.id}`, `customers/${MANAGER.id}`],
        },
      };
    const asked = /customers\/(\d+)\/googleAds:search$/.exec(url.pathname);
    if (!asked) return { status: 404, body: {} };
    const body = JSON.parse(await readBody(request)) as {
      query: string;
      pageToken?: string;
    };
    searches.push({
      query: body.query,
      loginCustomerId: request.headers["login-customer-id"] as
        | string
        | undefined,
    });
    const rows = rowsFor(body.query, asked[1]!);
    const half = Math.ceil(rows.length / 2);
    return {
      status: 200,
      body: body.pageToken
        ? { results: rows.slice(half) }
        : { results: rows.slice(0, half), nextPageToken: "2" },
    };
  }

  const server = createServer((request, response) => {
    void answer(request).then(({ status, body, location }) => {
      response.writeHead(status, {
        "content-type": "application/json",
        ...(location ? { location } : {}),
      });
      response.end(JSON.stringify(body ?? {}));
    });
  });
  await new Promise<void>((done, fail) => {
    server.once("error", fail);
    server.listen(port, "127.0.0.1", done);
  });
  return {
    searches,
    refreshTokens,
    accessTokens,
    newRefreshToken() {
      const token = randomUUID();
      refreshTokens.add(token);
      return token;
    },
    refuseWith(code: string | null) {
      refusal = code;
    },
    close: () =>
      new Promise((done) => {
        server.close(done);
        server.closeAllConnections();
      }),
  };
}
