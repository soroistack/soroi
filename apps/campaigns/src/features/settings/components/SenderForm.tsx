import type { Settings } from "~/features/settings/server/service";
import { useState } from "react";
import { Button, cn, inputClasses, TextField } from "@soroi/ui";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useTRPC } from "~/platform/trpc-client";
import { Section } from "~/ui/Section";

export function SenderForm({ settings }: { settings: Settings }) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const [form, setForm] = useState({
    fromName: settings.fromName,
    fromAddress: settings.fromAddress,
    replyTo: settings.replyTo,
    postalAddress: settings.postalAddress,
    accent: settings.accent,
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
    <Section
      title="Sender"
      text="Every campaign comes from this name and address. The footer shows your postal address."
    >
      <form
        className="grid gap-4 sm:grid-cols-2"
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
        <TextField
          label="From address"
          type="email"
          required
          placeholder="news@news.example.com"
          value={form.fromAddress}
          onChange={(event) => set({ fromAddress: event.target.value })}
        />
        <TextField
          label="Answers go to"
          type="email"
          placeholder="The from address"
          value={form.replyTo}
          onChange={(event) => set({ replyTo: event.target.value })}
        />
        <label className="flex flex-col gap-1.5">
          <span className="text-sm font-medium">
            Color of buttons and links
          </span>
          <input
            type="color"
            value={form.accent}
            onChange={(event) => set({ accent: event.target.value })}
            className={cn(inputClasses, "h-10 cursor-pointer p-1")}
          />
        </label>
        <label className="flex flex-col gap-1.5 sm:col-span-2">
          <span className="text-sm font-medium">Postal address</span>
          <textarea
            required
            rows={2}
            maxLength={500}
            value={form.postalAddress}
            onChange={(event) => set({ postalAddress: event.target.value })}
            className={cn(inputClasses, "py-2.5")}
          />
        </label>
        <Button
          type="submit"
          variant="primary"
          className="justify-self-start"
          loading={save.isPending}
        >
          Save
        </Button>
      </form>
    </Section>
  );
}
