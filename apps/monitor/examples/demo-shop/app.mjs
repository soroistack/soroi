// Demo Shop: a tiny shop with bugs on purpose. The server uses @soroi/sdk/errors like any Node app.
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, join } from "node:path";

import * as Errors from "../../../../packages/sdk/dist/server/errors.js";

Errors.init({
  dsn:
    process.env.SOROI_MONITOR_DSN ??
    "http://shopapi_pk_demo@localhost:3060/shop-api",
  release: "api@e4f5a6b",
});

const PORT = Number(process.env.PORT ?? 3061);
const PUBLIC_DIR = join(import.meta.dirname, "public");
const TYPES = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".css": "text/css",
};

const orders = new Map([
  ["1042", { id: 1042, status: "shipped", customer: { name: "Mari" } }],
]);

function sendJson(response, status, body) {
  response.writeHead(status, { "Content-Type": "application/json" });
  response.end(JSON.stringify(body));
}

async function readJson(request) {
  let body = "";
  for await (const chunk of request) body += chunk;
  return JSON.parse(body || "{}");
}

function getOrder(id) {
  const order = orders.get(id);
  // Bug: an unknown order id crashes instead of returning 404.
  return { id: order.id, status: order.status };
}

function shippingZone(order) {
  return order.shipping.address.zip.startsWith("1") ? "tallinn" : "estonia";
}

async function placeOrder(request) {
  const order = await readJson(request);
  const zone = shippingZone(order);
  return { orderId: 1043, zone };
}

function runMonthlyReport() {
  // Bug: the report job reads a setting that only exists in production.
  const limit = JSON.parse(process.env.REPORT_LIMITS).monthly;
  return limit;
}

async function route(request, response) {
  const url = new URL(request.url, "http://localhost");

  const orderMatch = /^\/api\/orders\/(\w+)$/.exec(url.pathname);
  if (orderMatch) return sendJson(response, 200, getOrder(orderMatch[1]));
  if (url.pathname === "/api/checkout" && request.method === "POST") {
    return sendJson(response, 200, await placeOrder(request));
  }
  if (url.pathname.startsWith("/api/coupons/"))
    return sendJson(response, 200, null);
  if (url.pathname === "/api/report" && request.method === "POST") {
    // Runs outside the request, like a timer or a queue job. Nothing catches it.
    setTimeout(runMonthlyReport, 10);
    return sendJson(response, 202, { started: true });
  }
  if (url.pathname.startsWith("/api/"))
    return sendJson(response, 404, { error: "Not found" });
  const file = url.pathname === "/" ? "index.html" : url.pathname.slice(1);
  try {
    const content = await readFile(join(PUBLIC_DIR, file));
    response.writeHead(200, {
      "Content-Type": TYPES[extname(file)] ?? "text/plain",
    });
    response.end(content);
  } catch {
    response.writeHead(404);
    response.end("Not found");
  }
}

createServer((request, response) => {
  route(request, response).catch((error) => {
    Errors.captureException(error, { request });
    console.error(error);
    sendJson(response, 500, { error: "Internal Server Error" });
  });
}).listen(PORT, () => console.log(`Demo Shop on http://localhost:${PORT}`));
