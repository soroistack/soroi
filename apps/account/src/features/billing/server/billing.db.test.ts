import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createServer } from "node:http";
import { after, before, describe, test } from "node:test";
import type { SuiteAppId } from "@soroi/suite/apps";
import type { DeployBilling } from "~/features/billing/server/deploy-billing";
import { createAuth, pg as pgAdapter } from "@soroi/auth";
import { readBillingMessage, signBillingMessage } from "@soroi/suite/billing";
import pg from "pg";
import { loadBillingPage } from "~/features/billing/server/billing-page";
import { handleChargeReport } from "~/features/billing/server/charge-report";
import { recordCharge } from "~/features/billing/server/charges";
import {
  readDeployBilling,
  readDeployInvoice,
} from "~/features/billing/server/deploy-billing";
import { migrateBilling } from "~/features/billing/server/migrations";

const databaseUrl = process.env.TEST_DATABASE_URL;
const secret = "test-deploy-secret-0123456789-0123456789";
const filesSecret = "test-files-secret-0123456789-0123456789-";

describe("billing", { skip: !databaseUrl }, () => {
  const pool = new pg.Pool({ connectionString: databaseUrl, max: 25 });
  let workspaceId = "";
  let otherWorkspaceId = "";

  async function newWorkspace() {
    const { rows } = await pool.query<{ id: string }>(
      "insert into auth.workspaces (name) values ('Billing test') returning id",
    );
    return rows[0]!.id;
  }

  before(async () => {
    await createAuth({
      url: "http://localhost:3000",
      secret: "test-identity-secret-test-identity-secret",
      db: pgAdapter(pool),
      methods: [],
      workspaces: { roles: ["owner", "admin", "member"] },
      migrate: "manual",
    }).migrate();
    await migrateBilling(pool);
    workspaceId = await newWorkspace();
    otherWorkspaceId = await newWorkspace();
  });

  after(async () => {
    const ids = [[workspaceId, otherWorkspaceId]];
    await pool.query(
      "delete from billing.charges where workspace_id = any($1)",
      ids,
    );
    await pool.query("delete from auth.workspaces where id = any($1)", ids);
    await pool.end();
  });

  const charge = (changes: object = {}) => ({
    workspaceId,
    key: `period:${randomUUID()}`,
    month: "2026-11",
    lines: [
      { description: "CX23 server in Falkenstein", netCents: 539 },
      { description: "Primary IPv4", netCents: 73 },
    ],
    ...changes,
  });

  async function send(
    data: unknown,
    from: { app: SuiteAppId; secret: string } = { app: "deploy", secret },
  ) {
    const response = await handleChargeReport(
      new Request("http://account.test/api/billing/charges", {
        method: "POST",
        body: signBillingMessage(from.secret, "charge", from.app, data),
      }),
      {
        pool,
        reporters: [
          { app: "deploy", secret },
          { app: "files", secret: filesSecret },
        ],
      },
    );
    return { status: response.status, body: await response.json() };
  }

  async function stored(key: string) {
    const { rows } = await pool.query<{ app: string; net_cents: number }>(
      "select app, net_cents from billing.charges where charge_key = $1 order by app",
      [key],
    );
    return rows;
  }

  test("a charge reported twice counts once", async () => {
    const report = charge();
    assert.deepEqual(await send(report), {
      status: 200,
      body: { repeated: false, netCents: 612 },
    });
    assert.deepEqual(await send(report), {
      status: 200,
      body: { repeated: true, netCents: 612 },
    });
    assert.deepEqual(await stored(report.key), [
      { app: "deploy", net_cents: 612 },
    ]);
  });

  test("twenty reports at the same moment count once, and all of them succeed", async () => {
    const report = charge();
    const answers = await Promise.all(
      Array.from({ length: 20 }, () => send(report)),
    );
    assert.ok(answers.every((answer) => answer.status === 200));
    assert.equal(answers.filter((answer) => !answer.body.repeated).length, 1);
    assert.equal((await stored(report.key)).length, 1);
  });

  test("a report that waits for one that fails is saved itself", async () => {
    const report = charge();
    const client = await pool.connect();
    await client.query("begin");
    await client.query(
      "insert into billing.charges (app, charge_key, workspace_id, month, lines, net_cents) values ('deploy', $1, $2, '2026-11', '[]', 1)",
      [report.key, workspaceId],
    );
    const waiting = recordCharge(pool, "deploy", report);
    await new Promise((resolve) => setTimeout(resolve, 100));
    await client.query("rollback");
    client.release();
    assert.deepEqual(await waiting, {
      ok: true,
      repeated: false,
      netCents: 612,
    });
  });

  test("the same key with another amount or workspace is refused, and the first stays", async () => {
    const report = charge();
    await send(report);
    for (const changes of [
      { lines: [{ description: "CX23 server in Falkenstein", netCents: 1 }] },
      { workspaceId: otherWorkspaceId },
      { month: "2026-12" },
    ]) {
      assert.deepEqual(await send({ ...report, ...changes }), {
        status: 409,
        body: { error: "different_charge" },
      });
    }
    assert.deepEqual(await stored(report.key), [
      { app: "deploy", net_cents: 612 },
    ]);

    const racing = charge();
    const answers = await Promise.all(
      [100, 200, 300].map((netCents) =>
        send({ ...racing, lines: [{ description: "Server", netCents }] }),
      ),
    );
    assert.deepEqual(
      answers.map((answer) => answer.status).sort(),
      [200, 409, 409],
    );
    assert.equal((await stored(racing.key)).length, 1);
  });

  test("two apps may use the same key", async () => {
    const report = charge();
    await send(report);
    const files = await send(report, { app: "files", secret: filesSecret });
    assert.equal(files.body.repeated, false);
    assert.equal((await stored(report.key)).length, 2);
  });

  test("only whole cents without VAT are accepted", async () => {
    const line = { description: "Server", netCents: 100 };
    const wrong = [
      { lines: [{ ...line, netCents: 100.5 }] },
      { lines: [{ ...line, netCents: 0 }] },
      { lines: [{ ...line, netCents: -100 }] },
      { lines: [{ ...line, netCents: "100" }] },
      { lines: [{ ...line, vatCents: 24 }] },
      { lines: [] },
      { lines: [line], totalCents: 124 },
      { lines: Array.from({ length: 3 }, () => ({ ...line, netCents: 5e6 })) },
      { month: "2026-13" },
    ];
    for (const changes of wrong) {
      const report = charge(changes);
      assert.equal((await send(report)).status, 400, JSON.stringify(changes));
      assert.equal((await stored(report.key)).length, 0);
    }
  });

  test("many small lines add up to the exact cent", async () => {
    const report = charge({
      lines: Array.from({ length: 1000 }, (_, index) => ({
        description: `Line ${index}`,
        netCents: (index % 7) + 1,
      })),
    });
    assert.equal((await send(report)).body.netCents, 142 * 28 + 21);
  });

  test("a report must be signed by the app it comes from", async () => {
    const report = charge();
    const foreign = [
      { app: "files" as const, secret },
      { app: "deploy" as const, secret: filesSecret },
      { app: "photos" as const, secret },
    ];
    for (const from of foreign) {
      assert.equal((await send(report, from)).status, 401);
    }
    assert.equal((await stored(report.key)).length, 0);
  });

  test("a charge outlives its workspace, and an unknown workspace gets none", async () => {
    assert.equal(
      (await send(charge({ workspaceId: randomUUID() }))).status,
      404,
    );

    const gone = await newWorkspace();
    const report = charge({ workspaceId: gone });
    await send(report);
    await pool.query("delete from auth.workspaces where id = $1", [gone]);
    assert.equal((await send(report)).body.repeated, true);
    assert.equal((await stored(report.key)).length, 1);
    await pool.query("delete from billing.charges where workspace_id = $1", [
      gone,
    ]);
  });

  const now = new Date("2026-12-23T12:00:00Z");
  const ready: DeployBilling = {
    state: "ready",
    summary: {
      card: { status: "active", brand: "visa", last4: "4242" },
      company: { name: null, vatId: null, vatIdStatus: null },
      pastDueSince: null,
      monthToDateCents: 2312,
      projectedMonthCents: 4100,
      invoices: [],
    },
  };

  test("a person without the right gets nothing, and Deploy is not asked", async () => {
    for (const role of ["member", "guest", ""]) {
      const page = await loadBillingPage(
        { userId: randomUUID(), workspaceId, role },
        {
          pool,
          readDeploy: () => assert.fail("Deploy was asked."),
          now,
        },
      );
      assert.deepEqual(page, { allowed: false });
    }
  });

  test("the page shows each app once, for this workspace and month", async () => {
    const lines = [{ description: "Storage", netCents: 240 }];
    const files = { app: "files" as const, secret: filesSecret };
    await send(charge({ month: "2026-12", lines }), files);
    await send(charge({ month: "2026-12", lines }), files);
    await send(charge({ month: "2026-11", lines }), files);
    await send(
      charge({ month: "2026-12", lines, workspaceId: otherWorkspaceId }),
      files,
    );
    await send(charge({ month: "2026-12" }));

    const load = (deploy: DeployBilling) =>
      loadBillingPage(
        { userId: randomUUID(), workspaceId, role: "admin" },
        { pool, readDeploy: () => Promise.resolve(deploy), now },
      );
    const filesCost = { app: "Files", soFarCents: 480, fullMonthCents: 480 };
    assert.deepEqual((await load(ready)).costs, [
      { app: "Deploy", soFarCents: 2312, fullMonthCents: 4100 },
      filesCost,
    ]);
    assert.deepEqual((await load({ state: "unavailable" })).costs, [filesCost]);
  });

  test("a wrong answer from Deploy is unavailable, never an empty bill", async () => {
    const person = { userId: randomUUID(), workspaceId };
    let answer = { status: 200, body: "" };
    let asked: unknown = null;
    const server = createServer((request, response) => {
      let message = "";
      request.on("data", (chunk) => (message += chunk));
      request.on("end", () => {
        asked = readBillingMessage(secret, "summary", "deploy", message)?.data;
        response.writeHead(answer.status).end(answer.body);
      });
    });
    await new Promise<void>((resolve) =>
      server.listen(0, "127.0.0.1", resolve),
    );
    const address = server.address();
    const port = address && typeof address === "object" ? address.port : 0;
    const read = (
      status: number,
      body: unknown,
      key: string | undefined = secret,
    ) => {
      answer = {
        status,
        body: typeof body === "string" ? body : JSON.stringify(body),
      };
      return readDeployBilling(person, {
        url: `http://127.0.0.1:${port}/`,
        secret: key,
      });
    };
    const silenced = console.error;
    console.error = () => {};
    try {
      assert.deepEqual(await read(200, ready.summary), ready);
      assert.deepEqual(asked, person);
      assert.deepEqual(await read(404, { error: "not_enabled" }), {
        state: "off",
      });
      const unavailable = { state: "unavailable" };
      assert.deepEqual(await read(404, "<html>"), unavailable);
      assert.deepEqual(await read(403, { error: "not_member" }), unavailable);
      assert.deepEqual(await read(500, ""), unavailable);
      assert.deepEqual(
        await read(200, { ...ready.summary, monthToDateCents: null }),
        unavailable,
      );
      assert.deepEqual(
        await readDeployBilling(person, {
          url: `http://127.0.0.1:${port}/`,
          secret: undefined,
        }),
        unavailable,
      );
      const readInvoice = (status: number, body: unknown) => {
        answer = { status, body: JSON.stringify(body) };
        return readDeployInvoice(
          { ...person, invoiceId: randomUUID() },
          { url: `http://127.0.0.1:${port}/`, secret },
        );
      };
      assert.deepEqual(await readInvoice(404, { error: "no_invoice" }), {
        state: "missing",
      });
      assert.deepEqual(await readInvoice(200, { number: "1" }), unavailable);
    } finally {
      console.error = silenced;
      server.close();
    }
  });
});
