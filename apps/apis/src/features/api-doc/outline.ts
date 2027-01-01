import { endpointKey } from "~/features/api-doc/api-doc";

interface Listed {
  method: string;
  path: string;
  name?: string;
  group?: string;
  about?: string;
}

export interface OutlineEndpoint {
  key: string;
  // The last part of the page address: "post-orders-id-cancel".
  slug: string;
  method: string;
  path: string;
  name?: string;
  about?: string;
}

export interface OutlineGroup {
  name: string;
  endpoints: OutlineEndpoint[];
}

// The menu and the overview of an API, without the details of its endpoints.
export interface Outline {
  name: string;
  about?: string;
  servers: { name?: string; url: string }[];
  headers: Record<string, string>;
  values: { name: string; about?: string }[];
  groups: OutlineGroup[];
  flows: { id: string; name: string; about?: string }[];
}

const NO_GROUP = "Other";

function slugOf(endpoint: Listed) {
  return endpointKey(endpoint)
    .toLowerCase()
    .replaceAll(/[^\p{L}\p{N}]+/gu, "-")
    .replaceAll(/^-|-$/g, "");
}

/** Every endpoint with its page address. "/a/{b}" and "/a/b" would share one, so the second gets a number. */
export function withSlugs<T extends Listed>(endpoints: T[]) {
  const taken = new Set<string>();
  return endpoints.map((endpoint) => {
    const base = slugOf(endpoint);
    let slug = base;
    for (let count = 2; taken.has(slug); count++) slug = `${base}-${count}`;
    taken.add(slug);
    return { slug, endpoint };
  });
}

export function outlineOf(doc: {
  name: string;
  about?: string;
  servers?: { name?: string; url: string }[];
  headers?: Record<string, string>;
  values?: { name: string; about?: string }[];
  endpoints?: Listed[];
  flows?: { id: string; name: string; about?: string }[];
}): Outline {
  const groups = new Map<string, OutlineEndpoint[]>();
  for (const { slug, endpoint } of withSlugs(doc.endpoints ?? [])) {
    const name = endpoint.group ?? NO_GROUP;
    const list = groups.get(name) ?? [];
    list.push({
      key: endpointKey(endpoint),
      slug,
      method: endpoint.method,
      path: endpoint.path,
      name: endpoint.name,
      about: endpoint.about,
    });
    groups.set(name, list);
  }
  const other = groups.get(NO_GROUP);
  groups.delete(NO_GROUP);
  return {
    name: doc.name,
    about: doc.about,
    servers: (doc.servers ?? []).map(({ name, url }) => ({ name, url })),
    headers: doc.headers ?? {},
    values: doc.values ?? [],
    groups: [
      ...[...groups].map(([name, endpoints]) => ({ name, endpoints })),
      ...(other
        ? [
            {
              name: groups.size > 0 ? NO_GROUP : "Endpoints",
              endpoints: other,
            },
          ]
        : []),
    ],
    flows: (doc.flows ?? []).map(({ id, name, about }) => ({
      id,
      name,
      about,
    })),
  };
}
