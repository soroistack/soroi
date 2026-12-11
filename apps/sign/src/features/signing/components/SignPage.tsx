import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useParams } from "@tanstack/react-router";
import { CircleCheck } from "lucide-react";
import { DownloadLinks } from "~/features/documents/components/DownloadLinks";
import { FilePreview } from "~/features/documents/components/FilePreview";
import { SignerItem } from "~/features/documents/components/SignerItem";
import {
  downloadUrl,
  fileUrl,
  formatDateTime,
  statusText,
} from "~/features/documents/format";
import { Logo } from "~/features/shell/components/Logo";
import { SignPanel } from "~/features/signing/components/SignPanel";
import { useTRPC } from "~/platform/trpc-client";

// The page a signer opens from the e-mail. No Soroi account needed: the link is the key.
export function SignPage() {
  const { token } = useParams({ from: "/s/$token" });
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const options = trpc.signing.view.queryOptions({ token });
  const { data: view } = useSuspenseQuery(options);
  const doc = view.document;
  const signed = view.signers.filter((row) => row.signedAt).length;
  const complete = doc.status === "signed";

  async function refresh() {
    await queryClient.invalidateQueries({ queryKey: options.queryKey });
  }

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="flex items-center gap-2 px-6 py-4">
        <Logo />
        <span className="font-display text-sm font-medium">Soroi Sign</span>
      </header>
      <main className="mx-auto grid w-full max-w-6xl gap-8 px-6 pb-12 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="flex min-w-0 flex-col gap-4">
          <div className="flex flex-col gap-1">
            <h1 className="font-display text-title font-medium tracking-tight break-words">
              {doc.title}
            </h1>
            <p className="text-fg-muted text-caption">
              {doc.fileName} · added {formatDateTime(doc.createdAt)}
            </p>
          </div>
          <FilePreview
            src={fileUrl(doc.id, token)}
            downloadHref={downloadUrl(doc.id, "file", token)}
            title={doc.title}
            fileName={doc.fileName}
            mime={doc.mime}
            size={doc.size}
          />
        </div>
        <aside className="flex flex-col gap-6 lg:sticky lg:top-8 lg:self-start">
          {view.me.signedAt ? (
            <section className="bg-raised/60 rounded-panel flex items-start gap-3 p-4">
              <CircleCheck className="text-add size-5 shrink-0" />
              <p className="text-sm">
                You signed on {formatDateTime(view.me.signedAt)}.
                {complete
                  ? " Everyone has signed."
                  : " The others get to sign next. This page shows when they have."}
              </p>
            </section>
          ) : (
            <SignPanel token={token} view={view} onSigned={refresh} />
          )}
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
                {statusText(signed, view.signers.length, complete)}
              </span>
            </div>
            <ul className="flex flex-col">
              {view.signers.map((signer) => (
                <SignerItem
                  key={signer.id}
                  signer={signer}
                  you={signer.id === view.me.id}
                />
              ))}
            </ul>
          </section>
          <section className="flex flex-col gap-2">
            <h2 className="font-medium">Download</h2>
            <DownloadLinks
              documentId={doc.id}
              token={token}
              hasSmartId={doc.hasSmartId}
              anySigned={signed > 0}
            />
            <p className="text-fg-subtle text-caption break-all">
              SHA-256 {doc.sha256}
            </p>
          </section>
        </aside>
      </main>
    </div>
  );
}
