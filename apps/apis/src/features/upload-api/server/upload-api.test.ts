import type { Actor } from "~/platform/actor";
import { afterAll, beforeAll, expect, it } from "vitest";
import {
  dropOwner,
  makeOwner,
  makeToken,
} from "~/features/members/server/test-people";
import {
  getProject,
  getProjects,
  postProject,
  putProject,
} from "~/features/upload-api/server/upload-api";
import { pool } from "~/platform/db";

const BASE = "http://apis.soroi.localhost:3265/api/projects";
const api = {
  name: "Kohvik API",
  folder: "/home/mari/kohvik",
  values: [{ name: "token", secret: true, value: "typed-by-mari" }],
  endpoints: [{ method: "get", path: "/menu", about: null }],
};

let owner: Actor;
let other: Actor;
let token: string;

beforeAll(async () => {
  owner = await makeOwner();
  other = await makeOwner();
  token = await makeToken(owner);
});

afterAll(async () => {
  await dropOwner(owner);
  await dropOwner(other);
  await pool.end();
});

function request(method: string, body?: unknown, headers = {}, as = token) {
  return new Request(BASE, {
    method,
    headers: { authorization: `Bearer ${as}`, ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

it("needs a token with the right scope, never a cookie", async () => {
  const cookie = new Request(BASE, { headers: { cookie: "soroi=anything" } });
  expect((await getProjects(cookie)).status).toBe(401);
  const wrong = await makeToken(owner, "other");
  expect((await getProjects(request("GET", undefined, {}, wrong))).status).toBe(
    401,
  );
});

it("saves a description and refuses to overwrite a newer one", async () => {
  const made = await postProject(request("POST", api));
  expect(made.status).toBe(201);
  const { id, version, publicUrl } = await made.json();
  expect([version, publicUrl]).toEqual([1, null]);

  const next = {
    ...api,
    endpoints: [...api.endpoints, { method: "POST", path: "/orders" }],
  };
  const saved = await putProject(
    request("PUT", next, { "if-match": '"1"' }),
    id,
  );
  expect((await saved.json()).version).toBe(2);
  const late = await putProject(request("PUT", api, { "if-match": '"1"' }), id);
  expect(late.status).toBe(409);

  const read = await (await getProject(request("GET"), id)).json();
  expect(read.api.endpoints).toHaveLength(2);
  expect(JSON.stringify(read)).not.toMatch(/typed-by-mari|\/home\/mari/);

  const stranger = await makeToken(other);
  expect(
    (await getProject(request("GET", undefined, {}, stranger), id)).status,
  ).toBe(404);
});

it("refuses a description with a real token and does not repeat it", async () => {
  const secret = "9f3c1b7ad2e84c55";
  const answer = await postProject(
    request("POST", { ...api, headers: { Authorization: `Bearer ${secret}` } }),
  );
  expect(answer.status).toBe(422);
  const { error } = await answer.json();
  expect(error).toContain("headers.Authorization");
  expect(error).not.toContain(secret);
});
