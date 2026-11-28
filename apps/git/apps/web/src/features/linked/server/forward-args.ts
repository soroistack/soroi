// How a push to a linked repo goes on to the original, and what its answer tells the person. Pure, so
// unit tests cover it.

interface Update {
  ref: string;
  before: string;
  after: string;
}

const isZero = (sha: string) => /^0+$/.test(sha);

// The refspecs and leases that ask the original for exactly the client's change. A fast-forward or a new
// ref is a plain push, so the original answers with its own rejection when it moved. A forced update
// asks for the old value with a lease, so it never overwrites work that only the original has.
export async function pushArgs(
  updates: Update[],
  ancestor: (before: string, after: string) => Promise<boolean>,
) {
  const leases: string[] = [];
  const specs: string[] = [];
  for (const u of updates) {
    if (isZero(u.after)) {
      leases.push(`--force-with-lease=${u.ref}:${u.before}`);
      specs.push(`:${u.ref}`);
    } else if (isZero(u.before) || (await ancestor(u.before, u.after))) {
      specs.push(`${u.after}:${u.ref}`);
    } else {
      leases.push(`--force-with-lease=${u.ref}:${u.before}`);
      specs.push(`+${u.after}:${u.ref}`);
    }
  }
  return [...leases, ...specs];
}

// The lines that tell the person why, from git push's output: the original's own "remote:" lines, and
// the refs it turned down with the reason.
export function pushReport(stdout: string, stderr: string) {
  const lines: string[] = [];
  for (const line of stderr.split("\n")) {
    const m = /^remote: ?(.*)$/.exec(line.trimEnd());
    if (m?.[1]?.trim()) lines.push(m[1]);
  }
  for (const line of stdout.split("\n")) {
    const [flag, refs = "", summary = ""] = line.split("\t");
    if (flag === "!")
      lines.push(`${refs.split(":")[1] ?? refs} ${summary}`.trim());
  }
  if (lines.length === 0)
    for (const line of stderr.split("\n"))
      if (/^(error|fatal):/.test(line)) lines.push(line);
  return lines;
}
