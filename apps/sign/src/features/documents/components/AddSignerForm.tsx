import { useState } from "react";
import { Button, inputClasses } from "@soroi/ui";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { UserPlus } from "lucide-react";
import { toast } from "sonner";
import { useTRPC } from "~/platform/trpc-client";

export function AddSignerForm({ documentId }: { documentId: string }) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const add = useMutation(
    trpc.documents.addSigner.mutationOptions({
      onSuccess: async (result) => {
        setName("");
        setEmail("");
        toast.success(
          result.invited
            ? "Invite sent."
            : "Added. Copy the link to send it yourself.",
        );
        await queryClient.invalidateQueries(trpc.documents.pathFilter());
      },
      onError: (error) => toast.error(error.message),
    }),
  );
  return (
    <form
      className="flex flex-col gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        add.mutate({ documentId, name, email, invite: true });
      }}
    >
      <span className="text-sm font-medium">Ask someone to sign</span>
      <input
        className={`${inputClasses} h-10`}
        placeholder="Name"
        value={name}
        onChange={(event) => setName(event.target.value)}
      />
      <div className="flex gap-2">
        <input
          className={`${inputClasses} h-10`}
          type="email"
          required
          placeholder="E-mail"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
        />
        <Button type="submit" loading={add.isPending}>
          <UserPlus />
          Invite
        </Button>
      </div>
    </form>
  );
}
