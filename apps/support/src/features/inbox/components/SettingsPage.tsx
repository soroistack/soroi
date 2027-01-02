import { useState } from "react";
import { appUrl } from "@soroi/suite/urls";
import {
  Button,
  buttonVariants,
  cn,
  inputClasses,
  noAutofill,
  PageHeader,
  TextField,
} from "@soroi/ui";
import {
  useMutation,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query";
import { toast } from "sonner";
import { CopyField } from "~/features/inbox/components/CopyField";
import { CustomerPreview } from "~/features/inbox/components/CustomerPreview";
import { SettingsSection } from "~/features/inbox/components/SettingsSection";
import { SOROI_DOMAIN } from "~/platform/suite-domain";
import { useTRPC } from "~/platform/trpc-client";

const AGENT_PROMPT =
  "Look at my open Soroi Support conversations that wait for an answer. Draft an answer for each one and show me the drafts before you send anything.";

export function SettingsPage() {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const { data: inbox } = useSuspenseQuery(trpc.inbox.get.queryOptions());
  const [form, setForm] = useState({
    name: inbox.name,
    greeting: inbox.greeting,
    emailName: inbox.emailName,
    notifyEmail: inbox.notifyEmail ?? "",
    allowedOrigins: inbox.allowedOrigins.join("\n"),
  });
  const save = useMutation(
    trpc.inbox.update.mutationOptions({
      onSuccess: async (saved) => {
        setForm((prev) => ({
          ...prev,
          emailName: saved.emailName,
          allowedOrigins: saved.allowedOrigins.join("\n"),
        }));
        await queryClient.invalidateQueries(trpc.inbox.get.pathFilter());
        toast.success("Saved.");
      },
      onError: (error) => toast.error(error.message),
    }),
  );
  const domain = inbox.address.split("@")[1];
  const set =
    (key: keyof typeof form) => (event: { target: { value: string } }) =>
      setForm((prev) => ({ ...prev, [key]: event.target.value }));

  return (
    <div className="flex-1 overflow-y-auto">
      <div className="mx-auto flex max-w-3xl flex-col gap-6 px-4 py-8 sm:px-6">
        <PageHeader title="Settings" />

        <SettingsSection
          title="Chat widget"
          text="Put this tag on every page of your site or app, before </body>. Visitors write without an account and see your answers live."
        >
          <CopyField label="Script tag" value={inbox.snippet} multiline />
          <CopyField label="Chat page" value={inbox.chatPageUrl} />
          <p className="text-fg-muted text-sm">
            The chat page is the same chat on a page of its own, for a link in
            your app or e-mails. Signed-in users: add{" "}
            <code className="font-mono text-xs">data-email</code> and{" "}
            <code className="font-mono text-xs">data-name</code> to the tag, so
            you know who writes.
          </p>
        </SettingsSection>

        <form
          className="flex flex-col gap-6"
          onSubmit={(event) => {
            event.preventDefault();
            save.mutate({
              name: form.name,
              greeting: form.greeting,
              emailName: form.emailName,
              notifyEmail: form.notifyEmail.trim() || null,
              allowedOrigins: form.allowedOrigins.split(/[\n,]/),
            });
          }}
        >
          <SettingsSection
            title="What customers see"
            text="Use the name of your company or product, not your own. Customers see it in the chat and as the sender of your e-mails."
          >
            <TextField
              {...noAutofill}
              label="Company or product name"
              value={form.name}
              onChange={set("name")}
              required
            />
            <label className="flex flex-col gap-1.5">
              <span className="text-sm font-medium">Greeting in the chat</span>
              <textarea
                {...noAutofill}
                rows={2}
                value={form.greeting}
                onChange={set("greeting")}
                required
                className={cn(inputClasses, "resize-y py-2 leading-6")}
              />
            </label>
            <CustomerPreview name={form.name} greeting={form.greeting} />
          </SettingsSection>

          <SettingsSection
            title="E-mail"
            text="E-mail to this address starts a conversation. Forward your own support address to it. The customer's reply to your answer comes back to the same conversation."
          >
            <CopyField label="Inbox address" value={inbox.address} />
            <label className="flex flex-col gap-1.5">
              <span className="text-sm font-medium">Address name</span>
              <div className="flex items-center gap-2">
                <input
                  {...noAutofill}
                  value={form.emailName}
                  onChange={set("emailName")}
                  className={cn(inputClasses, "h-10 flex-1 font-mono")}
                />
                <span className="text-fg-muted font-mono text-sm">
                  @{domain}
                </span>
              </div>
            </label>
            <TextField
              {...noAutofill}
              label="Send new questions to"
              type="email"
              placeholder="Nobody"
              value={form.notifyEmail}
              onChange={set("notifyEmail")}
            />
            {!inbox.emailOut || !inbox.emailIn ? (
              <p className="text-fg-muted bg-raised/60 rounded-control px-3 py-2 text-sm">
                {!inbox.emailOut
                  ? "E-mail out is off on this server: answers show only in the chat."
                  : "E-mail in is not set up on this server yet."}
              </p>
            ) : null}
          </SettingsSection>

          <SettingsSection
            title="Sites"
            text="The sites that may show the widget, one per line. Leave it empty to allow every site."
          >
            <textarea
              {...noAutofill}
              rows={3}
              value={form.allowedOrigins}
              onChange={set("allowedOrigins")}
              placeholder="https://example.com"
              aria-label="Sites"
              className={cn(inputClasses, "resize-y py-2 font-mono leading-6")}
            />
          </SettingsSection>

          <div className="flex justify-end">
            <Button type="submit" variant="primary" loading={save.isPending}>
              Save
            </Button>
          </div>
        </form>

        <SettingsSection
          title="Your agent"
          text="Support has no AI of its own. Connect your own agent to Soroi, give it access to Support, and ask it to answer questions."
        >
          <CopyField label="Prompt" value={AGENT_PROMPT} multiline />
          <a
            href={appUrl("account", SOROI_DOMAIN, "/agents")}
            className={cn(
              buttonVariants({ variant: "secondary", size: "sm" }),
              "self-start",
            )}
          >
            Agent access in Soroi Account
          </a>
        </SettingsSection>
      </div>
    </div>
  );
}
