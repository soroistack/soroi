import { readFileSync } from "node:fs";
import { request as httpRequest, type IncomingMessage, type ServerResponse } from "node:http";
import { createServer } from "node:https";
import type { AddressInfo } from "node:net";
import { inject } from "vitest";

export type SeenRequest = { method: string; path: string; authorization: string };

export type HttpsFake = {
  url: string;
  requests: SeenRequest[];
  close(): Promise<void>;
};

type Handler = (req: IncomingMessage, res: ServerResponse, body: string) => boolean | void;

// startHttpsFake serves https with the suite's self-signed certificate, which the server under test trusts.
// handle answers a request itself by returning true. Other requests go to proxyTo, when it is set, else 404.
// proxyTo can be a function, for a target that starts later.
export async function startHttpsFake(opts: { handle?: Handler; proxyTo?: string | (() => string) } = {}): Promise<HttpsFake> {
  const requests: SeenRequest[] = [];
  const srv = createServer({ cert: readFileSync(inject("tlsCert")), key: readFileSync(inject("tlsKey")) }, (req, res) => {
    requests.push({ method: req.method ?? "", path: req.url ?? "", authorization: String(req.headers.authorization ?? "") });
    const chunks: Buffer[] = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", () => {
      const body = Buffer.concat(chunks);
      if (opts.handle?.(req, res, body.toString("utf8"))) return;
      const proxyTo = typeof opts.proxyTo === "function" ? opts.proxyTo() : opts.proxyTo;
      if (!proxyTo) {
        res.statusCode = 404;
        res.end("not found");
        return;
      }
      const target = new URL(req.url ?? "/", proxyTo);
      const headers = { ...req.headers, host: target.host };
      const out = httpRequest(target, { method: req.method, headers }, (up) => {
        res.writeHead(up.statusCode ?? 502, up.headers);
        up.pipe(res);
      });
      out.on("error", () => {
        res.statusCode = 502;
        res.end();
      });
      out.end(body);
    });
  });
  await new Promise<void>((r) => srv.listen(0, "127.0.0.1", r));
  const port = (srv.address() as AddressInfo).port;
  return {
    url: `https://127.0.0.1:${port}`,
    requests,
    close: () =>
      new Promise((r) => {
        srv.closeAllConnections();
        srv.close(() => r());
      }),
  };
}

// tokenIn reads the secret from a Basic or Bearer Authorization header.
export function tokenIn(authorization: string): string {
  if (authorization.startsWith("Bearer ")) return authorization.slice(7);
  if (authorization.startsWith("Basic ")) {
    const decoded = Buffer.from(authorization.slice(6), "base64").toString("utf8");
    return decoded.slice(decoded.indexOf(":") + 1);
  }
  return "";
}
