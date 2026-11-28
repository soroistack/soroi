import { expect } from "vitest";

export type Res = { status: number; headers: Headers; text: string; json: any };

type Options = { headers?: Record<string, string>; contentType?: string; signal?: AbortSignal };

export type Client = {
  get(path: string, opts?: Options): Promise<Res>;
  post(path: string, body?: unknown, opts?: Options): Promise<Res>;
  put(path: string, body?: unknown, opts?: Options): Promise<Res>;
  patch(path: string, body?: unknown, opts?: Options): Promise<Res>;
  delete(path: string, opts?: Options): Promise<Res>;
  request(method: string, path: string, body?: unknown, opts?: Options): Promise<Res>;
};

// client sends requests to the server. With a token it sends "Authorization: Bearer <token>".
export function client(baseUrl: string, token?: string): Client {
  const request = async (method: string, path: string, body?: unknown, opts: Options = {}): Promise<Res> => {
    const headers: Record<string, string> = { ...opts.headers };
    if (token) headers.Authorization = `Bearer ${token}`;
    let payload: string | undefined;
    if (body !== undefined) {
      if (typeof body === "string") {
        payload = body;
        headers["Content-Type"] = opts.contentType ?? "text/plain";
      } else {
        payload = JSON.stringify(body);
        headers["Content-Type"] = "application/json";
      }
    }
    const resp = await fetch(baseUrl + path, { method, headers, body: payload, redirect: "manual", signal: opts.signal });
    const text = await resp.text();
    let json: any = undefined;
    try {
      json = text ? JSON.parse(text) : undefined;
    } catch {
      // Not JSON, for example a log or a file. text has it.
    }
    return { status: resp.status, headers: resp.headers, text, json };
  };
  return {
    request,
    get: (p, o) => request("GET", p, undefined, o),
    post: (p, b, o) => request("POST", p, b ?? {}, o),
    put: (p, b, o) => request("PUT", p, b ?? {}, o),
    patch: (p, b, o) => request("PATCH", p, b ?? {}, o),
    delete: (p, o) => request("DELETE", p, undefined, o),
  };
}

// expectStatus checks the status and returns the JSON body. The message shows the body on a mismatch.
export function expectStatus(res: Res, status: number): any {
  expect(res.status, `HTTP ${res.status}: ${res.text.slice(0, 500)}`).toBe(status);
  return res.json;
}

// expectError checks a 4xx or 5xx answer in the documented {"error": "..."} shape.
export function expectError(res: Res, status: number): string {
  expect(res.status, `HTTP ${res.status}: ${res.text.slice(0, 500)}`).toBe(status);
  expect(typeof res.json?.error, `error body: ${res.text.slice(0, 200)}`).toBe("string");
  return res.json.error;
}
