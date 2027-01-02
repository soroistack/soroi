import type { Settings } from "~/features/settings/server/service";
import { useState } from "react";
import { appUrl } from "@soroi/suite/urls";
import { Button, TextField } from "@soroi/ui";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { SOROI_DOMAIN } from "~/platform/suite-domain";
import { useTRPC } from "~/platform/trpc-client";
import { linkClasses } from "~/ui/link-classes";

export function SenderForm({ settings }: { settings: Settings }) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const [form, setForm] = useState({
    fromName: settings.fromName,
    fromAddress: settings.fromAddress,
    replyTo: settings.replyTo,
    postalAddress: settings.postalAddress,
  });
  const set = (patch: Partial<typeof form>) => setForm({ ...form, ...patch });
  const save = useMutation(
    trpc.settings.saveSender.mutationOptions({
      onSuccess: () => toast.success("Saved."),
      onError: (error) => toast.error(error.message),
      onSettled: () =>
        queryClient.invalidateQueries(trpc.settings.pathFilter()),
    }),
  );
  return (
    <form
      className="flex max-w-md flex-col gap-5"
      onSubmit={(event) => {
        event.preventDefault();
        save.mutate(form);
      }}
    >
      <TextField
        label="Name"
        required
        maxLength={100}
        value={form.fromName}
        onChange={(event) => set({ fromName: event.target.value })}
      />
      <div className="flex flex-col gap-1.5">
        <TextField
          label="From"
          type="email"
          required
          placeholder="news@example.com"
          value={form.fromAddress}
          onChange={(event) => set({ fromAddress: event.target.value })}
        />
        <p className="text-fg-muted text-sm">
          On a domain you confirmed in{" "}
          <a
            href={appUrl("send", SOROI_DOMAIN, "/domains")}
            className={linkClasses}
          >
            Soroi Send
          </a>
          .
        </p>
      </div>
      <TextField
        label="Answers go to"
        type="email"
        placeholder="The same address"
        value={form.replyTo}
        onChange={(event) => set({ replyTo: event.target.value })}
      />
      <TextField
        label="Postal address, in every footer"
        required
        maxLength={500}
        value={form.postalAddress}
        onChange={(event) => set({ postalAddress: event.target.value })}
      />
      <Button
        type="submit"
        variant="primary"
        className="self-start"
        loading={save.isPending}
      >
        Save
      </Button>
    </form>
  );
}
