import { useState } from "react";
import { Button, inputClasses } from "@soroi/ui";
import {
  useMutation,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query";
import { useNavigate, useRouteContext } from "@tanstack/react-router";
import { UserPlus } from "lucide-react";
import { toast } from "sonner";
import { CopyField } from "~/features/access/components/CopyField";
import { PersonRow } from "~/features/access/components/PersonRow";
import { useTRPC } from "~/platform/trpc-client";

// Who has access by name or e-mail. Members of the workspace add and remove people.
// A guest sees the same list and can leave.
export function PeopleSection({
  pageId,
  guest,
  sharedBy,
}: {
  pageId: string;
  guest: boolean;
  sharedBy: string | null;
}) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const { session } = useRouteContext({ from: "/_app" });
  const { data: people } = useSuspenseQuery(
    trpc.access.list.queryOptions({ pageId }),
  );
  const [email, setEmail] = useState("");
  const [unsent, setUnsent] = useState<{ email: string; link: string } | null>(
    null,
  );
  const refresh = () =>
    queryClient.invalidateQueries({
      queryKey: trpc.access.list.queryKey({ pageId }),
    });

  const invite = useMutation(
    trpc.access.invite.mutationOptions({
      onSuccess: (sent, input) => {
        setEmail("");
        setUnsent(
          sent.result === "email_off" && sent.link
            ? { email: input.email, link: sent.link }
            : null,
        );
        if (sent.result === "added")
          toast.success(`${input.email} can open the page now.`);
        if (sent.result === "sent")
          toast.success(`Invite sent to ${input.email}`);
        void refresh();
      },
      onError: (error) => toast.error(error.message),
    }),
  );
  const remove = useMutation(
    trpc.access.remove.mutationOptions({
      onSuccess: (_, input) => {
        const mine = people.find((row) => row.id === input.accessId);
        if (guest && mine?.userId === session.user.id) {
          void queryClient.invalidateQueries({
            queryKey: trpc.access.withMe.queryKey(),
          });
          toast.success("You left the page.");
          void navigate({ to: "/" });
          return;
        }
        void refresh();
      },
      onError: (error) => toast.error(error.message),
    }),
  );

  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-col gap-0.5">
        <h3 className="text-sm font-medium">People</h3>
        <p className="text-fg-muted text-caption">
          {guest
            ? `${sharedBy ?? "Someone"} shared this page with you. You can read and edit it.`
            : `Everyone in ${session.workspace?.name ?? "this workspace"} sees the page. Add people from outside: they can read and edit it. Someone without a Soroi account gets an e-mail with a sign-up link.`}
        </p>
      </div>
      {guest ? null : (
        <form
          className="flex gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            invite.mutate({ pageId, email: email.trim() });
          }}
        >
          <input
            type="email"
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="name@example.com"
            aria-label="E-mail address"
            className={`${inputClasses} h-10`}
          />
          <Button type="submit" loading={invite.isPending}>
            <UserPlus />
            Share
          </Button>
        </form>
      )}
      {unsent ? (
        <div className="rounded-control bg-raised flex flex-col gap-2 p-3">
          <p className="text-caption">
            Notes cannot send e-mail yet. Send {unsent.email} this sign-up link.
            The page opens after they sign up with that address.
          </p>
          <CopyField value={unsent.link} label="Sign-up link" />
        </div>
      ) : null}
      {people.length > 0 ? (
        <ul className="divide-line flex flex-col divide-y">
          {people.map((person) => {
            const mine = person.userId === session.user.id;
            return (
              <PersonRow
                key={person.id}
                person={person}
                removeLabel={guest ? (mine ? "Leave" : null) : "Remove"}
                removing={
                  remove.isPending && remove.variables.accessId === person.id
                }
                onRemove={() => remove.mutate({ accessId: person.id })}
              />
            );
          })}
        </ul>
      ) : null}
    </section>
  );
}
