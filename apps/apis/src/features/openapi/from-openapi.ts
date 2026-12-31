import type { ApiDocInput } from "~/features/api-doc/api-doc";

type Json = Record<string, any>;

const METHODS = ["get", "post", "put", "patch", "delete", "head", "options"];
const MAX_DEPTH = 6;

const BODY_TYPES: [string, "json" | "form" | "multipart" | "text"][] = [
  ["json", "json"],
  ["x-www-form-urlencoded", "form"],
  ["multipart", "multipart"],
  ["text", "text"],
];

/** The parts of an OpenAPI 3 document that a description has room for. */
export function fromOpenApi(spec: Json): ApiDocInput {
  function deref(node: Json | undefined): Json {
    let found = node ?? {};
    for (let hops = 0; typeof found.$ref === "string" && hops < 10; hops++) {
      const parts = found.$ref.replace(/^#\//, "").split("/");
      found =
        parts.reduce<any>(
          (at, part: string) =>
            at?.[part.replaceAll("~1", "/").replaceAll("~0", "~")],
          spec,
        ) ?? {};
    }
    return found;
  }

  // One object schema out of a schema and everything in its allOf.
  function whole(node: Json | undefined): Json {
    const schema = deref(node);
    if (!Array.isArray(schema.allOf)) return schema;
    const all = [...schema.allOf.map(whole), { ...schema, allOf: undefined }];
    return {
      ...Object.assign({}, ...all),
      properties: Object.assign({}, ...all.map((part) => part.properties)),
      required: all.flatMap((part) => part.required ?? []),
    };
  }

  function typeOf(schema: Json): string | undefined {
    const type = Array.isArray(schema.type)
      ? schema.type.filter((item: string) => item !== "null").join(" or ")
      : schema.type;
    if (type === "array") {
      const item = typeOf(whole(schema.items));
      return item ? `array of ${item}` : "array";
    }
    return type ?? (schema.properties ? "object" : undefined);
  }

  // `trail` holds the schemas around this one. A schema that contains itself stops there.
  function fieldsOf(node: Json, prefix = "", trail: Json[] = []): Json[] {
    const self = deref(node);
    if (trail.length > MAX_DEPTH || trail.includes(self)) return [];
    const inside = [...trail, self];
    const schema = whole(self);
    if (schema.items) return fieldsOf(schema.items, `${prefix}[]`, inside);
    return Object.entries<Json>(schema.properties ?? {}).flatMap(
      ([key, value]) => {
        const field = whole(value);
        const name = prefix ? `${prefix}.${key}` : key;
        return [
          {
            name,
            type: typeOf(field),
            required: schema.required?.includes(key) || undefined,
            about: field.description,
            options: field.enum?.filter((item: unknown) => item !== null),
          },
          ...fieldsOf(value, name, inside),
        ];
      },
    );
  }

  function exampleOf(node: Json | undefined, trail: Json[] = []): unknown {
    const self = deref(node);
    const schema = whole(self);
    if (schema.example !== undefined) return schema.example;
    if (schema.examples?.[0] !== undefined) return schema.examples[0];
    if (schema.default !== undefined) return schema.default;
    if (schema.enum) return schema.enum[0];
    if (trail.length > MAX_DEPTH || trail.includes(self)) return undefined;
    const inside = [...trail, self];
    const choice = schema.oneOf?.[0] ?? schema.anyOf?.[0];
    if (choice) return exampleOf(choice, inside);
    if (schema.properties)
      return Object.fromEntries(
        Object.entries<Json>(schema.properties).map(([key, value]) => [
          key,
          exampleOf(value, inside) ?? null,
        ]),
      );
    if (schema.items) {
      const item = exampleOf(schema.items, inside);
      return item === undefined ? [] : [item];
    }
    const type = Array.isArray(schema.type) ? schema.type[0] : schema.type;
    if (type === "string") return schema.format ?? "string";
    if (type === "integer" || type === "number") return schema.minimum ?? 1;
    return type === "boolean" ? true : undefined;
  }

  function mediaExample(media: Json) {
    const named = Object.values<Json>(media.examples ?? {})[0];
    return media.example ?? deref(named).value ?? exampleOf(media.schema);
  }

  function bodyOf(node: Json | undefined) {
    const { content } = deref(node);
    for (const [part, type] of BODY_TYPES) {
      const media = Object.entries<Json>(content ?? {}).find(([mime]) =>
        mime.includes(part),
      )?.[1];
      if (media)
        return {
          type,
          fields: fieldsOf(media.schema ?? {}) as any,
          example: mediaExample(media),
        };
    }
    return undefined;
  }

  const headers: Record<string, string> = {};
  const values: { name: string; secret: boolean }[] = [];
  for (const node of Object.values<Json>(
    spec.components?.securitySchemes ?? {},
  )) {
    const scheme = deref(node);
    const inHeader = scheme.type === "apiKey" && scheme.in === "header";
    const basic = String(scheme.scheme).toLowerCase() === "basic";
    if (!inHeader && !["http", "oauth2", "openIdConnect"].includes(scheme.type))
      continue;
    const name = inHeader ? "apiKey" : basic ? "credentials" : "token";
    headers[inHeader ? scheme.name : "Authorization"] ??= inHeader
      ? "{{apiKey}}"
      : `${basic ? "Basic" : "Bearer"} {{${name}}}`;
    if (!values.some((value) => value.name === name))
      values.push({ name, secret: true });
  }

  const endpoints = Object.entries<Json>(spec.paths ?? {}).flatMap(
    ([path, node]) => {
      const item = deref(node);
      return METHODS.filter((method) => item[method]).map((method) => {
        const call = item[method] as Json;
        const params = [...(item.parameters ?? []), ...(call.parameters ?? [])]
          .map(deref)
          .filter((param) => ["path", "query", "header"].includes(param.in));
        return {
          method,
          path,
          name: call.summary || undefined,
          group: call.tags?.[0],
          about: call.description,
          auth: (call.security ?? spec.security ?? []).length > 0,
          params: params.map((param) => {
            const schema = whole(param.schema);
            const example = param.example ?? schema.example ?? schema.default;
            return {
              name: param.name,
              in: param.in,
              type: typeOf(schema),
              required: param.required,
              about: param.description,
              example: typeof example === "object" ? undefined : example,
              options: schema.enum?.filter((entry: unknown) => entry !== null),
            };
          }),
          body: bodyOf(call.requestBody),
          responses: Object.entries<Json>(call.responses ?? {})
            .filter(([status]) => /^\d{3}$/.test(status))
            .map(([status, answer]) => {
              const { description, content } = deref(answer);
              const media = Object.entries<Json>(content ?? {}).find(([mime]) =>
                mime.includes("json"),
              )?.[1];
              return {
                status: Number(status),
                about: description,
                example: media && mediaExample(media),
              };
            }),
        };
      });
    },
  );

  return {
    name: spec.info?.title || "API",
    about: spec.info?.description,
    servers: (spec.servers ?? [])
      .filter((server: Json) => server.url)
      .map((server: Json) => ({ name: server.description, url: server.url })),
    headers,
    values,
    endpoints,
  };
}
