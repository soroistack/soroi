import type { SecretKind } from "~/features/secrets/secret-kinds";
import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { HiddenFieldInput } from "~/features/secrets/components/HiddenFieldInput";
import { KINDS, SECRET_KINDS } from "~/features/secrets/secret-kinds";
import { useTRPC } from "~/platform/trpc-client";
import { Button } from "~/ui/Button";
import { cn } from "~/ui/class-names";
import { Modal } from "~/ui/Modal";
import { TextField } from "~/ui/TextField";

export type SecretFormValues = {
  id: string;
  kind: SecretKind;
  name: string;
  url: string | null;
  username: string | null;
  fields: Record<string, string>;
};

export function SecretForm({
  projectId,
  initial,
  onClose,
}: {
  projectId: string;
  initial?: SecretFormValues;
  onClose: () => void;
}) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const [kind, setKind] = useState<SecretKind>(initial?.kind ?? "login");
  const onSuccess = async () => {
    await queryClient.invalidateQueries();
    onClose();
  };
  const create = useMutation(
    trpc.secrets.create.mutationOptions({
      onSuccess: async () => {
        toast.success("Secret saved");
        await onSuccess();
      },
    }),
  );
  const update = useMutation(
    trpc.secrets.update.mutationOptions({
      onSuccess: async ({ valueChanged }) => {
        toast.success(
          valueChanged ? "Secret saved. It counts as rotated." : "Secret saved",
        );
        await onSuccess();
      },
    }),
  );
  const error = create.error ?? update.error;
  const config = KINDS[kind];

  return (
    <Modal
      title={initial ? `Edit ${initial.name}` : "New secret"}
      onClose={onClose}
      wide
    >
      <form
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          const form = new FormData(event.currentTarget);
          const fields: Record<string, string> = {};
          for (const field of config.hidden) {
            fields[field.key] = String(form.get(`field.${field.key}`) ?? "");
          }
          const input = {
            projectId,
            kind,
            name: String(form.get("name")),
            url: String(form.get("url") ?? ""),
            username: String(form.get("username") ?? ""),
            fields,
          };
          if (initial) update.mutate({ ...input, secretId: initial.id });
          else create.mutate(input);
        }}
      >
        {initial ? null : (
          <div
            role="radiogroup"
            aria-label="Kind"
            className="bg-raised/60 rounded-control flex gap-1 p-1"
          >
            {SECRET_KINDS.map((option) => (
              <button
                key={option}
                type="button"
                role="radio"
                aria-checked={kind === option}
                onClick={() => setKind(option)}
                className={cn(
                  "rounded-chip flex-1 cursor-pointer px-3 py-1.5 text-sm transition-colors",
                  kind === option
                    ? "bg-surface text-fg shadow-highlight"
                    : "text-fg-muted hover:text-fg",
                )}
              >
                {KINDS[option].label}
              </button>
            ))}
          </div>
        )}
        <TextField
          key={`name-${kind}`}
          label="Name"
          name="name"
          required
          maxLength={120}
          defaultValue={initial?.name}
          placeholder={
            kind === "env"
              ? "Backend .env, production"
              : kind === "api_key"
                ? "Stripe secret key"
                : "AWS root"
          }
          autoFocus
        />
        {config.url || config.username ? (
          <div className="grid gap-4 sm:grid-cols-2">
            {config.url ? (
              <TextField
                label="URL"
                name="url"
                type="url"
                defaultValue={initial?.url ?? ""}
                placeholder="https://"
              />
            ) : null}
            {config.username ? (
              <TextField
                label="Username"
                name="username"
                defaultValue={initial?.username ?? ""}
                autoComplete="off"
              />
            ) : null}
          </div>
        ) : null}
        {config.hidden.map((field) => (
          <HiddenFieldInput
            key={`${kind}-${field.key}`}
            field={field}
            defaultValue={initial?.fields[field.key] ?? ""}
          />
        ))}
        {error ? <p className="text-danger text-sm">{error.message}</p> : null}
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button
            type="submit"
            variant="primary"
            loading={create.isPending || update.isPending}
          >
            Save secret
          </Button>
        </div>
      </form>
    </Modal>
  );
}
