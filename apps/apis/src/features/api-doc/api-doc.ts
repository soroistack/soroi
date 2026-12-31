import { z } from "zod/v4";

// One API description: the JSON that Soroi Roundtrip, agents and this app share. The field names are
// a contract with the desktop app (apps/roundtrip/src/guide.md in the soroi-desktop repo).
// Fields that are not listed here are dropped on the way in, so the folder on somebody's computer or
// a typed-in secret value is never stored.

// The desktop app may write null for a field that is not set.
const opt = <T extends z.ZodType>(schema: T) =>
  schema.nullish().transform((value) => value ?? undefined);

const name = z.string().trim().min(1).max(200);
const about = opt(z.string().max(10_000));
const scalar = z.union([z.string().max(5_000), z.number(), z.boolean()]);
const templates = z.record(z.string().max(200), z.string().max(5_000));
const inputs = z.record(z.string().max(200), z.unknown());
const method = z
  .string()
  .trim()
  .regex(/^[a-z]{1,20}$/i, "A method is one word, like GET")
  .toUpperCase();
const path = z.string().trim().min(1).max(500);

const serverSchema = z.object({
  name: opt(name),
  url: z.string().trim().min(1).max(500),
  live: opt(z.boolean()),
});

const valueSchema = z.object({
  name,
  about,
  secret: opt(z.boolean()),
});

const paramSchema = z.object({
  name,
  in: z.enum(["path", "query", "header"]),
  type: opt(z.string().max(200)),
  required: opt(z.boolean()),
  about,
  example: opt(scalar),
  options: opt(z.array(scalar).max(500)),
});

const fieldSchema = z.object({
  name,
  type: opt(z.string().max(200)),
  required: opt(z.boolean()),
  about,
  example: opt(z.unknown()),
  options: opt(z.array(scalar).max(500)),
});

const bodySchema = z.object({
  type: opt(z.enum(["json", "form", "multipart", "text"])),
  fields: opt(z.array(fieldSchema).max(1_000)),
  example: opt(z.unknown()),
});

const responseSchema = z.object({
  status: z.number().int().min(100).max(599),
  about,
  example: opt(z.unknown()),
});

const caseSchema = z.object({
  name: opt(name),
  expect: z.number().int().min(100).max(599),
  auth: opt(z.boolean()),
  params: opt(inputs),
  body: opt(z.unknown()),
});

const endpointSchema = z.object({
  method,
  path,
  name: opt(name),
  group: opt(name),
  about,
  source: opt(z.string().max(1_000)),
  auth: opt(z.boolean()),
  params: opt(z.array(paramSchema).max(300)),
  body: opt(bodySchema),
  responses: opt(z.array(responseSchema).max(100)),
  cases: opt(z.array(caseSchema).max(200)),
  save: opt(templates),
});

const stepSchema = z.object({
  call: z
    .string()
    .trim()
    .max(600)
    .regex(/^[a-z]+ +\S/i, 'A step calls an endpoint, like "POST /orders"')
    .transform((call) => {
      const [verb = "", ...rest] = call.split(/ +/);
      return endpointKey({ method: verb.toUpperCase(), path: rest.join(" ") });
    }),
  note: about,
  auth: opt(z.boolean()),
  params: opt(inputs),
  body: opt(z.unknown()),
  expect: opt(z.number().int().min(100).max(599)),
  save: opt(templates),
  inside: opt(
    z
      .array(z.object({ to: name, does: z.string().trim().max(1_000) }))
      .max(100),
  ),
});

const flowSchema = z.object({
  id: z.string().trim().min(1).max(100),
  name,
  about,
  steps: opt(z.array(stepSchema).max(100)),
});

const parts = {
  about,
  watch: opt(z.array(z.string().max(1_000)).max(500)),
  servers: opt(z.array(serverSchema).max(50)),
  headers: opt(templates),
  values: opt(z.array(valueSchema).max(200)),
  endpoints: opt(z.array(endpointSchema).max(3_000)),
  flows: opt(z.array(flowSchema).max(500)),
};

export const apiDocSchema = z.object({ name, ...parts });

// What an agent saves: only the parts that changed.
export const apiPatchSchema = z.object({
  name: opt(name),
  ...parts,
  remove: opt(z.array(z.string().max(600)).max(3_000)),
});

export type ApiDoc = z.output<typeof apiDocSchema>;
export type ApiDocInput = z.input<typeof apiDocSchema>;
export type ApiPatch = z.output<typeof apiPatchSchema>;
export type Server = z.output<typeof serverSchema>;
export type Endpoint = z.output<typeof endpointSchema>;
export type Param = z.output<typeof paramSchema>;
export type BodyField = z.output<typeof fieldSchema>;
export type ResponseInfo = z.output<typeof responseSchema>;
export type Case = z.output<typeof caseSchema>;
export type Flow = z.output<typeof flowSchema>;
export type Step = z.output<typeof stepSchema>;

/** The name of an endpoint everywhere: "POST /orders". */
export function endpointKey(endpoint: { method: string; path: string }) {
  return `${endpoint.method} ${endpoint.path}`;
}

export function flowKey(flow: { id: string }) {
  return `flow:${flow.id}`;
}

/** The keys of everything an owner can leave out of the public page. */
export function partKeys(doc: Pick<ApiDoc, "endpoints" | "flows">) {
  return [
    ...(doc.endpoints ?? []).map(endpointKey),
    ...(doc.flows ?? []).map(flowKey),
  ];
}
