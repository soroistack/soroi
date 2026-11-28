import type { TokenActor } from "~/features/api-tokens/server/service";
import type { DesignDocument, Op } from "~/features/design/design";
import type { ProjectRecord } from "~/features/projects/server/service";
import type { DbOrTx } from "~/platform/db";
import { applyOpsLocally } from "~/features/design/apply-local";
import { applyOps } from "~/features/design/server/apply-ops";
import { getDocument } from "~/features/design/server/queries";
import { lintDesign } from "~/features/middleware/design-lint";

// The MCP write gate. It runs the ops on a copy, lints the layers they touch and stops the
// write on an error. Unknown tokens always stop it; the god mode errors only when god mode is on.
export async function writeThroughMiddleware(
  db: DbOrTx,
  input: {
    project: ProjectRecord;
    token: TokenActor;
    message: string;
    buildOps: (doc: DesignDocument) => Op[] | { error: string };
  },
) {
  const doc = await getDocument(db, input.project.id);
  const built = input.buildOps(doc);
  if (!Array.isArray(built))
    return { ok: false as const, error: built.error, findings: [] };
  const next = applyOpsLocally(doc, built);
  const touched = new Set(
    built.flatMap((op) =>
      op.op === "create" ? [op.node.id] : op.op === "update" ? [op.id] : [],
    ),
  );
  const findings = lintDesign(next, touched);
  const blocking = findings.filter(
    (finding) =>
      finding.severity === "error" &&
      (input.project.godMode || finding.rule === "unknown-token"),
  );
  if (blocking.length > 0) {
    return {
      ok: false as const,
      error:
        "The design rules stopped this write. Fix the errors and send it again.",
      findings: blocking,
    };
  }
  const result = await applyOps(db, input.project.id, built, {
    source: "mcp",
    actor: `${input.token.userName} (${input.token.name})`,
    message: input.message,
  });
  if (!result.ok)
    return { ok: false as const, error: result.error, findings: [] };
  return {
    ok: true as const,
    version: result.version,
    warnings: findings.filter((finding) => finding.severity === "warning"),
  };
}
