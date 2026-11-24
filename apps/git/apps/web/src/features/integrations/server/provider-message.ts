// The provider's own words for a refusal. GitHub sends message and errors, GitLab sends message as a
// string, a list or field errors, or error.
export function providerMessage(body: unknown): string {
  if (!body || typeof body !== "object") return "";
  const b = body as Record<string, unknown>;
  const parts: string[] = [];
  const add = (v: unknown, field = "") => {
    if (typeof v === "string" && v.trim())
      parts.push(field ? `${field} ${v.trim()}` : v.trim());
    else if (Array.isArray(v)) for (const x of v) add(x, field);
    else if (v && typeof v === "object") {
      const o = v as Record<string, unknown>;
      if (typeof o.message === "string") add(o.message);
      else
        for (const [k, x] of Object.entries(o))
          if (k !== "resource" && k !== "code") add(x, k);
    }
  };
  // GitHub's generic "Validation Failed" says less than its errors list.
  const generic = new Set(["Validation Failed", "Unprocessable Entity"]);
  if (!generic.has(String(b.message))) add(b.message);
  add(b.errors);
  if (parts.length === 0) {
    add(b.message);
    add(b.error);
  }
  return [...new Set(parts)].join(". ");
}
