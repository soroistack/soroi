import type { DocumentDetail } from "~/features/documents/format";
import { Button } from "@soroi/ui";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Link2, Mail, X } from "lucide-react";
import { toast } from "sonner";
import { SignerItem } from "~/features/documents/components/SignerItem";
import { useTRPC } from "~/platform/trpc-client";

export function OwnerSignerList({ doc }: { doc: DocumentDetail }) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const refresh = () =>
    queryClient.invalidateQueries(trpc.documents.pathFilter());
  const invite = useMutation(
    trpc.documents.inviteAgain.mutationOptions({
      onSuccess: async () => {
        toast.success("Invite sent again.");
        await refresh();
      },
      onError: (error) => toast.error(error.message),
    }),
  );
  const remove = useMutation(
    trpc.documents.removeSigner.mutationOptions({
      onSuccess: refresh,
      onError: (error) => toast.error(error.message),
    }),
  );
  if (doc.signers.length === 0)
    return (
      <p className="text-fg-muted text-caption">
        Nobody is on the list yet. Invite people below, or sign it yourself.
      </p>
    );
  return (
    <ul className="flex flex-col">
      {doc.signers.map((signer) => (
        <SignerItem
          key={signer.id}
          signer={signer}
          you={signer.isOwner}
          actions={
            signer.signedAt ? null : (
              <>
                <Button
                  size="icon"
                  variant="ghost"
                  title="Copy the signing link"
                  aria-label="Copy the signing link"
                  onClick={() => {
                    void navigator.clipboard.writeText(signer.url);
                    toast.success("Link copied.");
                  }}
                >
                  <Link2 />
                </Button>
                {signer.isOwner ? null : (
                  <Button
                    size="icon"
                    variant="ghost"
                    title="Send the invite again"
                    aria-label="Send the invite again"
                    loading={
                      invite.isPending &&
                      invite.variables?.signerId === signer.id
                    }
                    onClick={() =>
                      invite.mutate({ documentId: doc.id, signerId: signer.id })
                    }
                  >
                    <Mail />
                  </Button>
                )}
                <Button
                  size="icon"
                  variant="ghost"
                  title="Take off the list"
                  aria-label="Take off the list"
                  onClick={() =>
                    remove.mutate({ documentId: doc.id, signerId: signer.id })
                  }
                >
                  <X />
                </Button>
              </>
            )
          }
        />
      ))}
    </ul>
  );
}
