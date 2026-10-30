import {
  useMutation,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { RefreshCw, ShieldCheck, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { CertificateStatusBadge } from "~/features/certificates/components/CertificateStatusBadge";
import { RequestCertificateDialog } from "~/features/certificates/components/RequestCertificateDialog";
import { UploadCertificateDialog } from "~/features/certificates/components/UploadCertificateDialog";
import { PlanConfirmDialog } from "~/features/operations/components/PlanConfirmDialog";
import { usePlannedChange } from "~/features/operations/components/use-planned-change";
import { useTRPC } from "~/platform/trpc-client";
import { Badge } from "~/ui/Badge";
import { Button } from "~/ui/Button";
import { EmptyState } from "~/ui/EmptyState";
import { GlassPanel } from "~/ui/GlassPanel";
import { IconButton } from "~/ui/IconButton";
import { PageHeader } from "~/ui/PageHeader";

export function CertificateList() {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const { data: certificates } = useSuspenseQuery(
    trpc.certificates.list.queryOptions(),
  );
  const invalidate = () =>
    queryClient.invalidateQueries({
      queryKey: trpc.certificates.list.queryKey(),
    });
  const change = usePlannedChange(trpc.certificates, {
    onExecuted: async ({ plan }) => {
      toast.success(`${plan.summary}: done.`);
      await invalidate();
    },
  });
  const refresh = useMutation(
    trpc.certificates.refresh.mutationOptions({
      onSuccess: invalidate,
      onError: (error) => toast.error(error.message),
    }),
  );
  const request = (input: { name: string; domainNames: string[] }) =>
    change.start({ operation: "certificate.create", input });
  const issuing = certificates.some(
    (certificate) => certificate.status === "issuing",
  );

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Certificates"
        description="TLS certificates for the HTTPS services of your load balancers."
        meta={`${certificates.length} ${certificates.length === 1 ? "certificate" : "certificates"}`}
        actions={
          <>
            {issuing ? (
              <Button
                variant="ghost"
                loading={refresh.isPending}
                onClick={() => refresh.mutate()}
              >
                <RefreshCw />
                Check issuance
              </Button>
            ) : null}
            <UploadCertificateDialog />
            <RequestCertificateDialog onRequest={request} />
          </>
        }
      />
      {certificates.length === 0 ? (
        <GlassPanel>
          <EmptyState
            icon={ShieldCheck}
            title="No certificates yet"
            description="Request a free Let's Encrypt certificate for a domain in your DNS zones, or upload your own"
          />
        </GlassPanel>
      ) : (
        <GlassPanel>
          <ul className="divide-line divide-y">
            {certificates.map((certificate) => (
              <li
                key={certificate.id}
                className="flex flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3 sm:px-5"
              >
                <span className="text-fg min-w-32 font-medium">
                  {certificate.name}
                </span>
                <CertificateStatusBadge status={certificate.status} />
                <Badge mono>
                  {certificate.type === "managed"
                    ? "Let's Encrypt"
                    : "Uploaded"}
                </Badge>
                <span className="text-fg font-mono text-sm break-all">
                  {certificate.domainNames.join(", ")}
                </span>
                <span className="text-fg-muted font-mono text-sm tabular-nums">
                  {certificate.notValidAfter
                    ? `until ${certificate.notValidAfter.slice(0, 10)}`
                    : "not issued yet"}
                </span>
                {certificate.usedBy.length > 0 ? (
                  <span className="text-fg-muted text-sm">
                    Used by{" "}
                    {certificate.usedBy.map((lb, index) => (
                      <span key={lb.id}>
                        {index > 0 ? ", " : ""}
                        <Link
                          to="/load-balancers/$loadBalancerId"
                          params={{ loadBalancerId: lb.id }}
                          className="text-fg hover:underline"
                        >
                          {lb.name}
                        </Link>
                      </span>
                    ))}
                  </span>
                ) : null}
                {certificate.error ? (
                  <span className="text-danger text-sm">
                    {certificate.error}
                  </span>
                ) : null}
                <IconButton
                  size="sm"
                  className="ml-auto"
                  label={`Delete certificate ${certificate.name}`}
                  icon={<Trash2 />}
                  disabled={change.planning}
                  onClick={() =>
                    void change.start({
                      operation: "certificate.delete",
                      input: { certificateId: certificate.id },
                    })
                  }
                />
              </li>
            ))}
          </ul>
        </GlassPanel>
      )}
      <PlanConfirmDialog
        change={change}
        confirmLabel={(plan) =>
          plan.operation === "certificate.delete"
            ? "Delete certificate"
            : "Request certificate"
        }
      />
    </div>
  );
}
