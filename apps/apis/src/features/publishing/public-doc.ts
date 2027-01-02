import type {
  ApiDoc,
  BodyField,
  Endpoint,
  Param,
  ResponseInfo,
  Step,
} from "~/features/api-doc/api-doc";
import { endpointKey, flowKey } from "~/features/api-doc/keys";

// What the owner decided for the public page.
export interface PublicChoices {
  // Endpoint and flow keys that stay private.
  leftOut: string[];
  // Addresses of the servers that the page may show. The others stay private.
  publicServers: string[];
}

export interface PublicEndpoint {
  method: string;
  path: string;
  name?: string;
  group?: string;
  about?: string;
  auth?: boolean;
  params: Param[];
  body?: {
    type: "json" | "form" | "multipart" | "text";
    fields: BodyField[];
    example?: Step["body"];
  };
  responses: ResponseInfo[];
}

export type PublicStep = Pick<
  Step,
  "call" | "note" | "auth" | "params" | "body" | "expect" | "save"
>;

export interface PublicFlow {
  id: string;
  name: string;
  about?: string;
  steps: PublicStep[];
}

export interface PublicApi {
  name: string;
  about?: string;
  servers: { name?: string; url: string }[];
  headers: Record<string, string>;
  values: { name: string; about?: string }[];
  endpoints: PublicEndpoint[];
  flows: PublicFlow[];
}

// "@/home/mari/photos/menu.jpg" sends a file from a computer. The page shows only "@menu.jpg".
function withoutFolders(body: Step["body"]): Step["body"] {
  if (typeof body === "string")
    return body.startsWith("@") ? `@${body.split(/[/\\]/).at(-1)}` : body;
  if (Array.isArray(body)) return body.map(withoutFolders);
  if (body && typeof body === "object")
    return Object.fromEntries(
      Object.entries(body).map(([key, value]) => [key, withoutFolders(value)]),
    );
  return body;
}

function publicField(field: BodyField): BodyField {
  return {
    name: field.name,
    type: field.type,
    required: field.required,
    about: field.about,
    example: field.example,
    options: field.options,
  };
}

function publicEndpoint(endpoint: Endpoint): PublicEndpoint {
  const { body } = endpoint;
  return {
    method: endpoint.method,
    path: endpoint.path,
    name: endpoint.name,
    group: endpoint.group,
    about: endpoint.about,
    auth: endpoint.auth,
    params: (endpoint.params ?? []).map((param) => ({
      name: param.name,
      in: param.in,
      type: param.type,
      required: param.required,
      about: param.about,
      example: param.example,
      options: param.options,
    })),
    body: body && {
      type: body.type ?? "json",
      fields: (body.fields ?? []).map(publicField),
      example:
        body.type === "multipart" ? withoutFolders(body.example) : body.example,
    },
    responses: (endpoint.responses ?? []).map((response) => ({
      status: response.status,
      about: response.about,
      fields: response.fields?.map(publicField),
      example: response.example,
    })),
  };
}

function publicStep(step: Step, endpoint: Endpoint): PublicStep {
  return {
    call: step.call,
    note: step.note,
    auth: step.auth,
    params: step.params,
    body:
      endpoint.body?.type === "multipart"
        ? withoutFolders(step.body)
        : step.body,
    expect: step.expect,
    save: step.save ?? endpoint.save,
  };
}

/**
 * The only way from a description to a public page. It names every field that goes out, so a new
 * private field stays private. Never here: source, watch, inside, cases, servers without the
 * owner's yes, and anything about an endpoint that is left out.
 */
export function publicApi(doc: ApiDoc, choices: PublicChoices): PublicApi {
  const leftOut = new Set(choices.leftOut);
  const shown = new Map(
    (doc.endpoints ?? [])
      .filter((endpoint) => !leftOut.has(endpointKey(endpoint)))
      .map((endpoint) => [endpointKey(endpoint), endpoint]),
  );
  const endpoints = [...shown.values()].map(publicEndpoint);
  // A flow names every endpoint it calls, so one private endpoint keeps the whole flow private.
  const flows = (doc.flows ?? [])
    .filter(
      (flow) =>
        !leftOut.has(flowKey(flow)) &&
        (flow.steps ?? []).every((step) => shown.has(step.call)),
    )
    .map((flow) => ({
      id: flow.id,
      name: flow.name,
      about: flow.about,
      steps: (flow.steps ?? []).map((step) =>
        publicStep(step, shown.get(step.call)!),
      ),
    }));
  const headers = endpoints.some((endpoint) => endpoint.auth)
    ? (doc.headers ?? {})
    : {};
  const text = JSON.stringify([headers, endpoints, flows]);
  return {
    name: doc.name,
    about: doc.about,
    servers: (doc.servers ?? [])
      .filter((server) => choices.publicServers.includes(server.url))
      .map((server) => ({ name: server.name, url: server.url })),
    headers,
    values: (doc.values ?? [])
      .filter((value) => text.includes(`{{${value.name}}}`))
      .map((value) => ({ name: value.name, about: value.about })),
    endpoints,
    flows,
  };
}

/** What the page leaves out, in numbers, for the owner. */
export function keptPrivate(doc: ApiDoc, choices: PublicChoices) {
  const endpoints = doc.endpoints ?? [];
  const open = publicApi(doc, choices);
  return {
    endpoints: endpoints.length - open.endpoints.length,
    flows: (doc.flows ?? []).length - open.flows.length,
    servers: (doc.servers ?? [])
      .filter((server) => !choices.publicServers.includes(server.url))
      .map((server) => server.name ?? server.url),
    cases: endpoints.reduce((sum, item) => sum + (item.cases?.length ?? 0), 0),
    sources: endpoints.filter((item) => item.source).length,
    inside: (doc.flows ?? []).reduce(
      (sum, flow) =>
        sum +
        (flow.steps ?? []).reduce(
          (n, step) => n + (step.inside?.length ?? 0),
          0,
        ),
      0,
    ),
    watched: doc.watch?.length ?? 0,
  };
}
