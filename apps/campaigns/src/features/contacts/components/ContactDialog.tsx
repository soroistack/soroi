import type { ContactItem } from "~/features/contacts/server/service";
import { useState } from "react";
import { Button, ConfirmButton, Modal, TextField } from "@soroi/ui";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useMoment } from "~/features/clock/use-moment";
import { ContactChip } from "~/features/contacts/components/ContactChip";
import { splitTags } from "~/features/contacts/csv";
import { useTRPC } from "~/platform/trpc-client";

export function ContactDialog({
  contact,
  onClose,
}: {
  contact: ContactItem | null;
  onClose: () => void;
}) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const moment = useMoment();
  const [address, setAddress] = useState("");
  const [name, setName] = useState(contact?.name ?? "");
  const [tags, setTags] = useState(contact?.tags.join(", ") ?? "");
  const [consentSource, setConsentSource] = useState("");
  const result = {
    onSuccess: async () => {
      await queryClient.invalidateQueries(trpc.contacts.pathFilter());
      onClose();
    },
    onError: (error: { message: string }) => toast.error(error.message),
  };
  const add = useMutation(trpc.contacts.add.mutationOptions(result));
  const update = useMutation(trpc.contacts.update.mutationOptions(result));
  const remove = useMutation(trpc.contacts.remove.mutationOptions(result));
  const asksConsent = !contact || contact.status === "no-consent";

  return (
    <Modal title={contact?.address ?? "Add a contact"} onClose={onClose}>
      <form
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          const input = { name, tags: splitTags(tags), consentSource };
          if (contact) update.mutate({ id: contact.id, ...input });
          else add.mutate({ address, ...input });
        }}
      >
        {contact ? (
          <div className="text-fg-muted flex flex-wrap items-center gap-2 text-sm">
            <ContactChip status={contact.status} />
            {contact.consentAt
              ? `Agreed ${moment(contact.consentAt)}${contact.consentSource ? `, ${contact.consentSource}` : ""}`
              : null}
          </div>
        ) : (
          <TextField
            label="E-mail"
            type="email"
            required
            autoFocus
            value={address}
            onChange={(event) => setAddress(event.target.value)}
          />
        )}
        <TextField
          label="Name"
          value={name}
          maxLength={200}
          onChange={(event) => setName(event.target.value)}
        />
        <TextField
          label="Tags, with commas"
          value={tags}
          onChange={(event) => setTags(event.target.value)}
        />
        {asksConsent ? (
          <TextField
            label="Where they agreed to get your mail"
            placeholder="Paper form at the shop. Leave empty if they did not"
            value={consentSource}
            maxLength={300}
            onChange={(event) => setConsentSource(event.target.value)}
          />
        ) : null}
        <div className="flex justify-between gap-2">
          {contact ? (
            <ConfirmButton
              variant="ghost"
              confirmLabel="Delete for good"
              loading={remove.isPending}
              onConfirm={() => remove.mutate({ id: contact.id })}
            >
              Delete
            </ConfirmButton>
          ) : (
            <span />
          )}
          <Button
            type="submit"
            variant="primary"
            loading={add.isPending || update.isPending}
          >
            {contact ? "Save" : "Add"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
