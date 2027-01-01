import type { ApiDoc, ApiPatch } from "~/features/api-doc/api-doc";
import { endpointKey } from "~/features/api-doc/api-doc";

// A part that comes twice keeps its first place and its last text.
function mergeParts<T>(
  before: T[] | undefined,
  changed: T[] | undefined,
  keyOf: (part: T) => string,
  removed: Set<string>,
) {
  const parts = new Map<string, T>();
  for (const part of [...(before ?? []), ...(changed ?? [])])
    parts.set(keyOf(part), part);
  return [...parts]
    .filter(([key]) => !removed.has(key))
    .map(([, part]) => part);
}

/**
 * The description after an agent's save. An endpoint or flow in the patch replaces the whole old one,
 * the others stay. `remove` names endpoints ("GET /old") and flows by id.
 */
export function applyPatch(before: ApiDoc, patch: ApiPatch): ApiDoc {
  const removed = new Set(patch.remove);
  return {
    name: patch.name ?? before.name,
    about: patch.about ?? before.about,
    watch: patch.watch ?? before.watch,
    servers: patch.servers ?? before.servers,
    headers: patch.headers ?? before.headers,
    values: patch.values ?? before.values,
    endpoints: mergeParts(
      before.endpoints,
      patch.endpoints,
      endpointKey,
      removed,
    ),
    flows: mergeParts(before.flows, patch.flows, (flow) => flow.id, removed),
  };
}

/** A whole description with every endpoint and flow only once. */
export function withoutRepeats(doc: ApiDoc): ApiDoc {
  return applyPatch(
    { ...doc, endpoints: [], flows: [] },
    {
      ...doc,
      remove: undefined,
    },
  );
}
