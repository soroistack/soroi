import { readFileSync } from "node:fs";
import { resolve } from "node:path";
// Demo seed: five projects with a week of errors in the Acme workspace. Run: pnpm seed (it wipes the
// database first). The workspace comes from the account seed: run `pnpm seed` in apps/account first.
// Every event goes through the real protocol parser and ingest, like an SDK sent it.
import type { IncomingEvent, IncomingReport } from "~/features/events/protocol";
import { desc, eq } from "drizzle-orm";
import pg from "pg";
import {
  eventSchema,
  reportSchema,
  toNormalizedEvent,
  toNormalizedReport,
} from "~/features/events/protocol";
import { ingestEvent } from "~/features/events/server/ingest";
import { saveReport } from "~/features/reports/server/reports";
import { db, sqlite } from "~/platform/db";
import { event, issue, project, report } from "~/platform/schema";

const HOUR = 3_600_000;
const NOW = Date.now();
const DEMO_DIR = resolve("examples/demo-shop");

let randomState = 42;
function random() {
  randomState = (randomState * 1_103_515_245 + 12_345) % 2_147_483_648;
  return randomState / 2_147_483_648;
}
function pick<T>(items: T[]): T {
  return items[Math.floor(random() * items.length)] as T;
}
function hoursAgo(hours: number) {
  return new Date(NOW - hours * HOUR);
}

type Frame = NonNullable<
  NonNullable<IncomingEvent["exception"]>["frames"]
>[number];

// A frame from a real demo file, with the same source lines the SDK would send.
function demoFrame(file: string, fn: string, text: string, url: string): Frame {
  const lines = readFileSync(resolve(DEMO_DIR, file), "utf8").split("\n");
  const index = lines.findIndex((line) => line.includes(text));
  if (index === -1) throw new Error(`"${text}" is not in ${file}`);
  return {
    file: url,
    function: fn,
    line: index + 1,
    column: 12,
    inApp: true,
    context: {
      pre: lines.slice(Math.max(0, index - 5), index),
      line: lines[index] ?? "",
      post: lines.slice(index + 1, index + 6),
    },
  };
}

function codeFrame(
  file: string,
  fn: string,
  line: number,
  code: string[],
  at: number,
): Frame {
  return {
    file,
    function: fn,
    line,
    inApp: true,
    context: {
      pre: code.slice(0, at),
      line: code[at] ?? "",
      post: code.slice(at + 1),
    },
  };
}

type Scheduled = { at: Date; run: () => void };
const timeline: Scheduled[] = [];

function spread(
  projectId: string,
  fromHoursAgo: number,
  toHoursAgo: number,
  count: number,
  build: (at: Date) => IncomingEvent,
) {
  for (let index = 0; index < count; index++) {
    const at = hoursAgo(toHoursAgo + random() * (fromHoursAgo - toHoursAgo));
    timeline.push({
      at,
      run: () => {
        const parsed = eventSchema.parse({
          ...build(at),
          timestamp: at.toISOString(),
        });
        ingestEvent(db, projectId, toNormalizedEvent(parsed, at, null));
      },
    });
  }
}

// A person clicks Resolve or Ignore at that moment.
function setStatus(
  hours: number,
  title: string,
  status: "resolved" | "ignored",
) {
  timeline.push({
    at: hoursAgo(hours),
    run: () =>
      db
        .update(issue)
        .set({
          status,
          resolvedAt: status === "resolved" ? hoursAgo(hours) : null,
        })
        .where(eq(issue.title, title))
        .run(),
  });
}

const USERS = Array.from({ length: 60 }, (_, index) => ({
  id: `u_${4800 + index}`,
  email: `${pick(["mari", "jaan", "kati", "peeter", "liis", "toomas", "anna", "karl"])}${index}@example.com`,
}));
const BROWSERS = [
  { browser: "Chrome 142", os: "Windows" },
  { browser: "Chrome 142", os: "macOS" },
  { browser: "Safari 19", os: "iOS" },
  { browser: "Firefox 145", os: "Linux" },
  { browser: "Edge 142", os: "Windows" },
];

const SHOP_JS = "http://localhost:3061/shop.js";
const WEB_RELEASES: [number, string][] = [
  [5, "web@8c41d2e"],
  [26, "web@7a8b9c0"],
  [50, "web@3d4e5f6"],
  [74, "web@9a0b1c2"],
  [120, "web@5d6e7f8"],
  [168, "web@1a2b3c4"],
];
function webRelease(at: Date) {
  const hours = (NOW - at.getTime()) / HOUR;
  return (
    WEB_RELEASES.find(([deployed]) => deployed >= hours)?.[1] ?? "web@1a2b3c4"
  );
}

function browserEvent(
  at: Date,
  type: string,
  message: string,
  frames: Frame[],
  clicks: string[],
): IncomingEvent {
  return {
    platform: "javascript",
    sdk: { name: "hibi.js", version: "0.1.0" },
    release: webRelease(at),
    environment: "production",
    exception: { type, message, frames },
    request: { method: "GET", url: "http://localhost:3061/" },
    user: pick(USERS),
    tags: { ...pick(BROWSERS), url: "/" },
    breadcrumbs: clicks.map((click, index) => ({
      timestamp: new Date(
        at.getTime() - (clicks.length - index) * 3000,
      ).toISOString(),
      category: "click",
      message: click,
    })),
  };
}

function seedShopWeb() {
  spread("shop-web", 73.5, 0.05, 340, (at) =>
    browserEvent(
      at,
      "TypeError",
      "Cannot read properties of undefined (reading 'percent')",
      [
        demoFrame(
          "public/shop.js",
          "linePrice",
          "const percent = item.discount.percent;",
          SHOP_JS,
        ),
        demoFrame(
          "public/shop.js",
          "renderCartLine",
          "formatPrice(linePrice(item))",
          SHOP_JS,
        ),
        demoFrame(
          "public/shop.js",
          "renderCart",
          "cart.map(renderCartLine)",
          SHOP_JS,
        ),
        demoFrame("public/shop.js", "addToCart", "  renderCart();", SHOP_JS),
        demoFrame(
          "public/shop.js",
          "add-socks",
          '"add-socks": () => addToCart("socks")',
          SHOP_JS,
        ),
        demoFrame(
          "public/shop.js",
          "HTMLDocument.onAction",
          "actions[button.dataset.action]?.();",
          SHOP_JS,
        ),
      ],
      ["Add socks to cart"],
    ),
  );
  const delivery = (at: Date) =>
    browserEvent(
      at,
      "RangeError",
      "Invalid time value",
      [
        demoFrame(
          "public/shop.js",
          "formatDeliveryDate",
          "new Date(order.deliveryDate).toISOString()",
          SHOP_JS,
        ),
        demoFrame(
          "public/shop.js",
          "Object.showDeliveryDate [as delivery]",
          "textContent = formatDeliveryDate(order)",
          SHOP_JS,
        ),
        demoFrame(
          "public/shop.js",
          "HTMLDocument.onAction",
          "actions[button.dataset.action]?.();",
          SHOP_JS,
        ),
      ],
      ["Show delivery date"],
    );
  spread("shop-web", 119, 51, 90, delivery);
  setStatus(50, "RangeError", "resolved");
  spread("shop-web", 4.5, 0.1, 38, delivery);
  spread("shop-web", 3, 0.2, 22, (at) =>
    browserEvent(
      at,
      "TypeError",
      "Cannot read properties of null (reading 'code')",
      [
        demoFrame(
          "public/shop.js",
          "async Object.applyCoupon [as coupon]",
          "textContent = `${coupon.code} applied`",
          SHOP_JS,
        ),
      ],
      ["Apply coupon"],
    ),
  );
  spread("shop-web", 25.5, 20, 160, (at) =>
    browserEvent(at, "ChunkLoadError", "Loading chunk 412 failed.", [], []),
  );
  setStatus(18, "ChunkLoadError", "resolved");
  spread("shop-web", 160, 1, 45, (at) =>
    browserEvent(at, "ReferenceError", "gtag is not defined", [], []),
  );
  setStatus(150, "ReferenceError", "ignored");
}

const APP_JS = `${DEMO_DIR}/app.mjs`;

function nodeEvent(
  at: Date,
  type: string,
  message: string,
  frames: Frame[],
  request?: { method: string; url: string },
): IncomingEvent {
  return {
    platform: "node",
    sdk: { name: "hibi.js", version: "0.1.0" },
    release: at.getTime() < NOW - 30 * HOUR ? "api@d3e4f5a" : "api@e4f5a6b",
    environment: "production",
    exception: { type, message, frames },
    request: request
      ? { ...request, headers: { "user-agent": "Mozilla/5.0 Chrome/142.0" } }
      : undefined,
    tags: {
      runtime: "node 22.21.1",
      os: "linux",
      server: pick(["api-1", "api-2"]),
    },
  };
}

function seedShopApi() {
  spread("shop-api", 29.5, 0.1, 120, (at) =>
    nodeEvent(
      at,
      "TypeError",
      "Cannot read properties of undefined (reading 'id')",
      [
        demoFrame(
          "app.mjs",
          "getOrder",
          "return { id: order.id, status: order.status };",
          APP_JS,
        ),
        demoFrame(
          "app.mjs",
          "route",
          "if (orderMatch) return sendJson",
          APP_JS,
        ),
        demoFrame(
          "app.mjs",
          "Server.<anonymous>",
          "route(request, response).catch",
          APP_JS,
        ),
        {
          file: "node:events",
          function: "Server.emit",
          line: 519,
          column: 28,
          inApp: false,
        },
      ],
      {
        method: "GET",
        url: `/api/orders/${9000 + Math.floor(random() * 999)}`,
      },
    ),
  );
  spread("shop-api", 97, 0.3, 210, (at) =>
    nodeEvent(
      at,
      "TypeError",
      "Cannot read properties of undefined (reading 'address')",
      [
        demoFrame(
          "app.mjs",
          "shippingZone",
          "return order.shipping.address.zip",
          APP_JS,
        ),
        demoFrame(
          "app.mjs",
          "placeOrder",
          "const zone = shippingZone(order);",
          APP_JS,
        ),
        {
          file: "node:internal/process/task_queues",
          function: "process.processTicksAndRejections",
          line: 105,
          column: 5,
          inApp: false,
        },
        demoFrame(
          "app.mjs",
          "async route",
          "return sendJson(response, 200, await placeOrder(request));",
          APP_JS,
        ),
      ],
      { method: "POST", url: "/api/checkout" },
    ),
  );
  spread("shop-api", 60, 2, 4, (at) => ({
    ...nodeEvent(at, "SyntaxError", '"undefined" is not valid JSON', [
      { file: "<anonymous>", function: "JSON.parse", inApp: false },
      demoFrame(
        "app.mjs",
        "Timeout.runMonthlyReport [as _onTimeout]",
        "JSON.parse(process.env.REPORT_LIMITS)",
        APP_JS,
      ),
    ]),
    level: "fatal",
  }));
}

const INVOICE_CODE = [
  "    public function totals(Invoice $invoice): array",
  "    {",
  "        $subtotal = $invoice->lines->sum('amount');",
  "        // Reverse charge customers have no VAT rate in the table.",
  "        $rate = $this->rates[$invoice->customer->country]['vat_rate'];",
  "        return ['subtotal' => $subtotal, 'vat' => $subtotal * $rate];",
  "    }",
];

function seedBilling() {
  spread("billing", 13.5, 0.4, 18, (at) => ({
    platform: "php",
    sdk: { name: "hibi.php", version: "0.1.0" },
    release: "2.4.0",
    environment: "production",
    exception: {
      type: "ErrorException",
      message: 'Undefined array key "vat_rate"',
      frames: [
        codeFrame(
          "/var/www/billing/app/Services/InvoiceTotals.php",
          "Illuminate\\Foundation\\Bootstrap\\HandleExceptions->handleError",
          38,
          INVOICE_CODE,
          4,
        ),
        codeFrame(
          "/var/www/billing/app/Jobs/SendMonthlyInvoices.php",
          "App\\Services\\InvoiceTotals->totals",
          27,
          [
            "        foreach ($this->customers() as $customer) {",
            "            $invoice = Invoice::draft($customer, $this->period);",
            "            $totals = $this->totals->totals($invoice);",
            "            Mail::to($customer)->send(new InvoiceMail($invoice, $totals));",
            "        }",
          ],
          2,
        ),
        {
          file: "/var/www/billing/vendor/laravel/framework/src/Illuminate/Queue/CallQueuedHandler.php",
          function: "App\\Jobs\\SendMonthlyInvoices->handle",
          line: 132,
          inApp: false,
        },
      ],
    },
    user: { id: "17", email: "liis@example.com" },
    tags: { runtime: "php 8.4.6", os: "Linux", queue: "invoices" },
  }));
  spread("billing", 70, 1, 26, (at) => ({
    platform: "php",
    sdk: { name: "hibi.php", version: "0.1.0" },
    release: at.getTime() < NOW - 14 * HOUR ? "2.3.9" : "2.4.0",
    environment: "production",
    exception: {
      type: "ConnectionException",
      message:
        "cURL error 28: Operation timed out after 10001 milliseconds (see https://curl.haxx.se/libcurl/c/libcurl-errors.html) for https://api.stripe.com/v1/charges",
      frames: [
        {
          file: "/var/www/billing/vendor/laravel/framework/src/Illuminate/Http/Client/PendingRequest.php",
          function: "Illuminate\\Http\\Client\\PendingRequest->send",
          line: 951,
          inApp: false,
        },
        codeFrame(
          "/var/www/billing/app/Http/Controllers/PaymentController.php",
          "App\\Http\\Controllers\\PaymentController->store",
          44,
          [
            "        $charge = Http::withToken(config('services.stripe.secret'))",
            "            ->timeout(10)",
            "            ->post('https://api.stripe.com/v1/charges', $payload);",
          ],
          2,
        ),
      ],
    },
    request: { method: "POST", url: "https://billing.example.com/payments" },
    user: pick(USERS),
    tags: { runtime: "php 8.4.6", os: "Linux", route: "POST /payments" },
  }));
}

function seedReports() {
  spread("reports", 80, 0.8, 11, () => ({
    platform: "python",
    sdk: { name: "hibi.python", version: "0.1.0" },
    release: "reports@1.8.1",
    environment: "production",
    exception: {
      type: "ZeroDivisionError",
      message: "division by zero",
      frames: [
        codeFrame(
          "/app/reports/metrics.py",
          "conversion_rate",
          31,
          [
            "def conversion_rate(visits, orders):",
            "    # New shops have no visits on their first day.",
            "    return round(orders / visits * 100, 1)",
          ],
          2,
        ),
        codeFrame(
          "/app/reports/views.py",
          "daily_summary",
          58,
          [
            "    for shop in Shop.objects.active():",
            "        rate = conversion_rate(shop.visits_today(), shop.orders_today())",
            "        rows.append({'shop': shop.name, 'rate': rate})",
          ],
          1,
        ),
        {
          file: "/usr/local/lib/python3.13/site-packages/django/core/handlers/base.py",
          function: "_get_response",
          line: 197,
          inApp: false,
        },
      ],
    },
    request: { method: "GET", url: "https://reports.example.com/daily/" },
    user: pick(USERS),
    tags: { runtime: "python 3.13.1", os: "Linux", route: "daily/" },
  }));
}

const DESKTOP_TAGS = [
  { os: "Arch Linux", arch: "x86_64" },
  { os: "macOS 15.2", arch: "aarch64" },
  { os: "Ubuntu 24.04.1 LTS", arch: "x86_64" },
];

function seedNotesDesktop() {
  spread("notes-desktop", 40, 0.3, 7, () => ({
    platform: "rust",
    sdk: { name: "soroi-errors", version: "0.1.0" },
    level: "fatal",
    release: "soroi-notes@0.3.0",
    environment: "production",
    exception: {
      type: "panic",
      message: "called `Option::unwrap()` on a `None` value",
      frames: [
        codeFrame(
          "apps/soroi-notes/src/sync.rs",
          "soroi_notes::sync::merge_page",
          88,
          [
            "    let remote = pages.get(&local.id);",
            "    // A page deleted on another device has no remote copy.",
            "    let remote = remote.unwrap();",
            "    local.merge(remote)",
          ],
          2,
        ),
        {
          file: "apps/soroi-notes/src/sync.rs",
          function: "soroi_notes::sync::pull",
          line: 41,
          inApp: true,
        },
        {
          file: "/rustc/4eb161250e340c8f48f66e2b929ef4a5bed7c181/library/std/src/thread/mod.rs",
          function: "std::thread::Builder::spawn_unchecked_::{{closure}}",
          line: 559,
          inApp: false,
        },
      ],
    },
    tags: { ...pick(DESKTOP_TAGS), thread: "sync" },
    breadcrumbs: [
      { category: "app", message: "started 0.3.0" },
      { category: "sync", message: "pulled 12 pages" },
      { category: "ui", message: "opened page Weekly plan" },
    ],
  }));
}

// Bug reports come after the events, so one can link to the last panic.
function seedBugReports() {
  const lastPanic = db
    .select({ id: event.id, timestamp: event.timestamp })
    .from(event)
    .where(eq(event.projectId, "notes-desktop"))
    .orderBy(desc(event.timestamp))
    .limit(1)
    .get();
  const reports: [string, number, IncomingReport][] = [
    [
      "notes-desktop",
      0.2,
      {
        message:
          "The app closed when I opened Weekly plan right after sync.\nIt happened twice today.",
        email: "liis@example.com",
        release: "soroi-notes@0.3.0",
        environment: "production",
        platform: "rust",
        sdk: { name: "soroi-errors", version: "0.1.0" },
        tags: { os: "Arch Linux", arch: "x86_64" },
        breadcrumbs: [
          { category: "app", message: "started 0.3.0" },
          { category: "ui", message: "opened Report a bug" },
        ],
        lastEventId: lastPanic?.id,
      },
    ],
    [
      "notes-desktop",
      30,
      {
        message: "Dark mode text in the sidebar is hard to read.",
        release: "soroi-notes@0.2.9",
        platform: "rust",
        sdk: { name: "soroi-errors", version: "0.1.0" },
        tags: { os: "macOS 15.2", arch: "aarch64" },
      },
    ],
    [
      "shop-web",
      5,
      {
        message: "The delivery date shows yesterday's date.",
        email: "kati7@example.com",
        release: "web@8c41d2e",
        environment: "production",
        platform: "javascript",
        sdk: { name: "hibi.js", version: "0.1.0" },
        tags: { browser: "Safari 19", os: "iOS", url: "/checkout" },
        breadcrumbs: [
          { category: "navigation", message: "/cart" },
          { category: "click", message: "Checkout" },
        ],
      },
    ],
  ];
  for (const [projectId, hours, input] of reports) {
    saveReport(
      db,
      projectId,
      toNormalizedReport(reportSchema.parse(input), hoursAgo(hours)),
    );
  }
}

async function acmeWorkspaceId() {
  const identity = new pg.Pool({
    connectionString: process.env.IDENTITY_DATABASE_URL,
  });
  const { rows } = await identity.query<{ id: string }>(
    "select id from auth.workspaces where name = 'Acme'",
  );
  await identity.end();
  if (!rows[0])
    throw new Error(
      "No Acme workspace. Run `pnpm seed` in apps/account first.",
    );
  return rows[0].id;
}

async function main() {
  const workspaceId = await acmeWorkspaceId();
  db.delete(report).run();
  db.delete(event).run();
  db.delete(issue).run();
  db.delete(project).run();
  // Restarts the ids at 1, so links to seeded issues stay the same after each seed.
  sqlite.exec("delete from sqlite_sequence");
  db.insert(project)
    .values([
      {
        id: "shop-web",
        name: "Demo Shop web",
        platform: "javascript",
        publicKey: "shopweb_pk_demo",
      },
      {
        id: "shop-api",
        name: "Demo Shop API",
        platform: "node",
        publicKey: "shopapi_pk_demo",
      },
      {
        id: "billing",
        name: "Billing",
        platform: "laravel",
        publicKey: "billing_pk_demo",
      },
      {
        id: "reports",
        name: "Reports",
        platform: "django",
        publicKey: "reports_pk_demo",
      },
      {
        id: "notes-desktop",
        name: "Notes desktop",
        platform: "rust",
        publicKey: "notesdesktop_pk_demo",
      },
    ])
    .run();
  db.update(project).set({ workspaceId }).run();

  seedShopWeb();
  seedShopApi();
  seedBilling();
  seedReports();
  seedNotesDesktop();
  timeline.sort((a, b) => a.at.getTime() - b.at.getTime());
  for (const item of timeline) item.run();
  seedBugReports();
  const { count } = sqlite
    .prepare("select count(*) as count from event")
    .get() as { count: number };
  console.log(`Seeded 5 projects, ${count} events and 3 bug reports.`);
}

await main();
