import { createHmac } from "node:crypto";
import { createServer, type IncomingHttpHeaders } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll } from "vitest";
import { waitFor } from "./wait";

export type Delivery = { headers: IncomingHttpHeaders; raw: string; body: any; event: string; signature: string };

export type Sink = {
  url: string;
  deliveries: Delivery[];
  // next waits for a delivery that matches and was not returned before.
  next(match: (d: Delivery) => boolean, timeout?: number): Promise<Delivery>;
  close(): Promise<void>;
};

// startSink is a webhook receiver. It records every POST and answers 200.
export async function startSink(): Promise<Sink> {
  const deliveries: Delivery[] = [];
  const taken = new Set<Delivery>();
  const srv = createServer((req, res) => {
    let raw = "";
    req.setEncoding("utf8");
    req.on("data", (c) => (raw += c));
    req.on("end", () => {
      let body: any;
      try {
        body = JSON.parse(raw);
      } catch {
        body = undefined;
      }
      deliveries.push({
        headers: req.headers,
        raw,
        body,
        event: String(req.headers["x-plaingit-event"] ?? ""),
        signature: String(req.headers["x-hub-signature-256"] ?? ""),
      });
      res.end("ok");
    });
  });
  await new Promise<void>((r) => srv.listen(0, "127.0.0.1", r));
  const port = (srv.address() as AddressInfo).port;
  return {
    url: `http://127.0.0.1:${port}/hook`,
    deliveries,
    next: (match, timeout = 10_000) =>
      waitFor(() => {
        const d = deliveries.find((x) => !taken.has(x) && match(x));
        if (d) taken.add(d);
        return d;
      }, { timeout, what: "a webhook delivery" }),
    close: () => new Promise((r) => srv.close(() => r())),
  };
}

export function useSink(): Sink {
  const holder = {} as Sink;
  beforeAll(async () => {
    Object.assign(holder, await startSink());
  });
  afterAll(async () => {
    await holder.close?.();
  });
  return holder;
}

export function sign(secret: string, raw: string) {
  return "sha256=" + createHmac("sha256", secret).update(raw).digest("hex");
}
