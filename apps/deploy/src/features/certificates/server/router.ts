import { randomUUID } from "node:crypto";
import {
  CERTIFICATE_OPERATIONS,
  planCertificateInput,
  uploadCertificateRequest,
} from "~/features/certificates/certificates";
import {
  parseCertificatePem,
  privateKeyMatches,
} from "~/features/certificates/server/pem";
import {
  dropPrivateKey,
  stashPrivateKey,
} from "~/features/certificates/server/private-key-stash";
import {
  listCertificates,
  refreshIssuingCertificates,
} from "~/features/certificates/server/service";
import {
  createPlanProcedures,
  unwrapRefusal,
} from "~/features/operations/server/plan-procedures";
import { runOperation } from "~/features/operations/server/service";
import { activeWorkspaceProcedure } from "~/features/workspaces/server/active-workspace-procedure";
import {
  createTRPCRouter,
  trpcError,
  workspaceProcedure,
} from "~/platform/trpc";

export const certificatesRouter = createTRPCRouter({
  list: workspaceProcedure.query(({ ctx }) =>
    listCertificates(ctx.db, ctx.workspace.id),
  ),

  refresh: activeWorkspaceProcedure.mutation(({ ctx }) =>
    refreshIssuingCertificates(ctx.db, ctx.workspace.id),
  ),

  // The private key stays in memory for this one request. The free upload plan runs at once,
  // so execute finds the key by its random ref. The key is dropped whatever happens.
  upload: activeWorkspaceProcedure
    .input(uploadCertificateRequest)
    .mutation(async ({ ctx, input }) => {
      const parsed = parseCertificatePem(input.certificate);
      if (!parsed.ok) throw trpcError("BAD_REQUEST", parsed.reason);
      if (!privateKeyMatches(input.certificate, input.privateKey)) {
        throw trpcError(
          "BAD_REQUEST",
          "The private key does not belong to this certificate.",
        );
      }
      const privateKeyRef = randomUUID();
      stashPrivateKey(privateKeyRef, input.privateKey);
      try {
        const planned = unwrapRefusal(
          await runOperation(ctx.db, {
            workspace: ctx.workspace,
            actor: { type: "user", userId: ctx.user.id },
            operation: "certificate.upload",
            input: {
              name: input.name,
              certificate: input.certificate,
              privateKeyRef,
            },
          }),
        );
        if (!("execution" in planned)) {
          throw trpcError(
            "PRECONDITION_FAILED",
            planned.decision.outcome === "reject"
              ? planned.decision.reason
              : "Soroi Deploy could not upload the certificate now. Try again.",
          );
        }
        const executed = unwrapRefusal(planned.execution);
        return { plan: executed.plan, result: executed.result };
      } finally {
        dropPrivateKey(privateKeyRef);
      }
    }),

  ...createPlanProcedures(planCertificateInput, CERTIFICATE_OPERATIONS),
});
