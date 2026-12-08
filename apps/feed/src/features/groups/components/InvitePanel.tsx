import type { GroupDetail } from "~/platform/router-types";
import { useState } from "react";
import { appUrl } from "@soroi/suite/urls";
import { Button, inputClasses } from "@soroi/ui";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Copy, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { SOROI_DOMAIN } from "~/platform/suite-domain";
import { useTRPC } from "~/platform/trpc-client";

export function InvitePanel({ group }: { group: GroupDetail }) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const [email, setEmail] = useState("");
  const refresh = () =>
    Promise.all([
      queryClient.invalidateQueries(
        trpc.groups.get.queryFilter({ groupId: group.id }),
      ),
      queryClient.invalidateQueries(trpc.groups.list.queryFilter()),
    ]);
  const link = group.inviteToken
    ? appUrl("feed", SOROI_DOMAIN, `/join/${group.inviteToken}`)
    : null;

  const invite = useMutation(
    trpc.groups.inviteByEmail.mutationOptions({
      onSuccess: async ({ invite: result }) => {
        setEmail("");
        toast.success(
          result === "added"
            ? "They have a Soroi account, so they are in the group now."
            : result === "sent"
              ? "Invite sent. They join when they sign up with that e-mail."
              : "Invite saved. Feed cannot send e-mail yet, so send them the link.",
        );
        await refresh();
      },
      onError: (error) => toast.error(error.message),
    }),
  );
  const reset = useMutation(
    trpc.groups.resetInviteLink.mutationOptions({
      onSuccess: async () => {
        toast.success("New link made. The old one no longer works.");
        await refresh();
      },
      onError: (error) => toast.error(error.message),
    }),
  );

  return (
    <section className="rounded-panel bg-surface flex flex-col gap-5 p-5">
      <h2 className="font-display text-base font-medium tracking-tight">
        Invite friends
      </h2>
      {link ? (
        <div className="flex flex-col gap-2">
          <span className="text-sm font-medium">Invite link</span>
          <div className="flex gap-2">
            <input
              readOnly
              value={link}
              aria-label="Invite link"
              onFocus={(event) => event.currentTarget.select()}
              className={`${inputClasses} h-10 font-mono text-xs`}
            />
            <Button
              type="button"
              onClick={() => {
                void navigator.clipboard.writeText(link);
                toast.success("Link copied.");
              }}
            >
              <Copy />
              Copy
            </Button>
          </div>
          <p className="text-fg-subtle text-caption flex flex-wrap items-center gap-x-2">
            Anyone with the link can join after they sign in.
            <button
              type="button"
              disabled={reset.isPending}
              onClick={() => reset.mutate({ groupId: group.id })}
              className="hover:text-fg inline-flex cursor-pointer items-center gap-1 underline-offset-2 hover:underline"
            >
              <RefreshCw className="size-3" />
              Make a new link
            </button>
          </p>
        </div>
      ) : (
        <p className="text-fg-muted text-sm">
          The owner of the group has the invite link. You can invite by e-mail.
        </p>
      )}
      <form
        className="flex flex-col gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          invite.mutate({ groupId: group.id, email });
        }}
      >
        <label htmlFor="invite-email" className="text-sm font-medium">
          Invite by e-mail
        </label>
        <div className="flex gap-2">
          <input
            id="invite-email"
            type="email"
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="friend@example.com"
            className={`${inputClasses} h-10`}
          />
          <Button type="submit" disabled={invite.isPending || !email.trim()}>
            Invite
          </Button>
        </div>
      </form>
    </section>
  );
}
