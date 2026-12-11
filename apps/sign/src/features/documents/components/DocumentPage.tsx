import { Button, ConfirmButton } from "@soroi/ui";
import {
  useMutation,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query";
import { useNavigate, useParams } from "@tanstack/react-router";
import { PenLine, Send, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { AddSignerForm } from "~/features/documents/components/AddSignerForm";
import { DownloadLinks } from "~/features/documents/components/DownloadLinks";
import { FilePreview } from "~/features/documents/components/FilePreview";
import { OwnerSignerList } from "~/features/documents/components/OwnerSignerList";
import {
  downloadUrl,
  fileUrl,
  formatDateTime,
  statusText,
} from "~/features/documents/format";
import { useTRPC } from "~/platform/trpc-client";

export function DocumentPage() {
  const { documentId } = useParams({ from: "/_app/d/$documentId" });
  const trpc = useTRPC();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { data: doc } = useSuspenseQuery(
    trpc.documents.get.queryOptions({ documentId }),
  );
  const signed = doc.signers.filter((row) => row.signedAt).length;
  const complete = doc.status === "signed";
  const me = doc.signers.find((row) => row.isOwner);

  const signMyself = useMutation(
    trpc.documents.signMyself.mutationOptions({
      onSuccess: (url) => window.location.assign(url),
      onError: (error) => toast.error(error.message),
    }),
  );
  const sendAll = useMutation(
    trpc.documents.sendToEveryone.mutationOptions({
      onSuccess: async (count) => {
        toast.success(`Sent to ${count} people.`);
        await queryClient.invalidateQueries(trpc.documents.pathFilter());
      },
      onError: (error) => toast.error(error.message),
    }),
  );
  const remove = useMutation(
    trpc.documents.delete.mutationOptions({
      onSuccess: async () => {
        await queryClient.invalidateQueries(trpc.documents.pathFilter());
        await navigate({ to: "/" });
      },
      onError: (error) => toast.error(error.message),
    }),
  );

  return (
    <div className="mx-auto grid w-full max-w-6xl gap-8 px-6 py-8 lg:grid-cols-[minmax(0,1fr)_22rem]">
      <div className="flex min-w-0 flex-col gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="font-display text-title font-medium tracking-tight break-words">
            {doc.title}
          </h1>
          <p className="text-fg-muted text-caption">
            {doc.fileName}
            {doc.source
              ? ` · from Soroi ${doc.source === "pdf" ? "PDF" : doc.source[0]!.toUpperCase() + doc.source.slice(1)}`
              : ""}
            {` · added ${formatDateTime(doc.createdAt)}`}
          </p>
        </div>
        <FilePreview
          src={fileUrl(doc.id)}
          downloadHref={downloadUrl(doc.id, "file")}
          title={doc.title}
          fileName={doc.fileName}
          mime={doc.mime}
          size={doc.size}
        />
      </div>
      <aside className="flex flex-col gap-6 lg:sticky lg:top-8 lg:self-start">
        <section className="flex flex-col gap-2">
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="font-medium">Signatures</h2>
            <span
              className={
                complete
                  ? "text-add text-caption font-medium"
                  : "text-fg-muted text-caption"
              }
            >
              {statusText(signed, doc.signers.length, complete)}
            </span>
          </div>
          <OwnerSignerList doc={doc} />
        </section>
        {complete ? (
          <section className="bg-raised/60 rounded-panel flex flex-col gap-3 p-4">
            <p className="text-sm">
              {doc.sentAt
                ? `Sent to everyone ${formatDateTime(doc.sentAt)}.`
                : "Everyone has signed. Send each person the signed files, so nobody has to forward them."}
            </p>
            <Button
              variant={doc.sentAt ? "secondary" : "primary"}
              loading={sendAll.isPending}
              onClick={() => sendAll.mutate({ documentId: doc.id })}
            >
              <Send />
              {doc.sentAt ? "Send again" : "E-mail everyone the signed files"}
            </Button>
          </section>
        ) : (
          <>
            {me?.signedAt ? null : (
              <Button
                variant="primary"
                loading={signMyself.isPending}
                onClick={() => signMyself.mutate({ documentId: doc.id })}
              >
                <PenLine />
                Sign it yourself
              </Button>
            )}
            <AddSignerForm documentId={doc.id} />
          </>
        )}
        <section className="flex flex-col gap-2">
          <h2 className="font-medium">Download</h2>
          <DownloadLinks
            documentId={doc.id}
            hasSmartId={doc.hasSmartId}
            anySigned={signed > 0}
          />
          <p className="text-fg-subtle text-caption break-all">
            SHA-256 {doc.sha256}
          </p>
        </section>
        <ConfirmButton
          variant="ghost"
          size="sm"
          className="self-start"
          confirmLabel={
            signed > 0 ? "Delete with its signatures" : "Delete for good"
          }
          onConfirm={() => remove.mutate({ documentId: doc.id })}
        >
          <Trash2 />
          Delete document
        </ConfirmButton>
      </aside>
    </div>
  );
}
