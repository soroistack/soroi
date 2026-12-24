import type { Member } from "~/features/members/server/members";
import { Avatar, Button, buttonVariants } from "@soroi/ui";
import { useMutation } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { usePersonalChange } from "~/features/personal/components/use-personal-change";
import { useTRPC } from "~/platform/trpc-client";

// The page behind an invite link. Without a person the link is the visitor's own or does not work.
export function JoinPage({
  code,
  person,
  problem,
}: {
  code: string;
  person: Member | null;
  problem: string | null;
}) {
  const trpc = useTRPC();
  const navigate = useNavigate();
  const { refresh, onError } = usePersonalChange();
  const accept = useMutation(
    trpc.personal.link.accept.mutationOptions({
      onSuccess: async ({ channelId }) => {
        await refresh();
        await navigate({ to: "/personal/$channelId", params: { channelId } });
      },
      onError,
    }),
  );
  return (
    <div className="bg-canvas grid flex-1 place-items-center overflow-y-auto px-4 py-10">
      <div className="flex w-full max-w-md flex-col items-start gap-4">
        {person ? (
          <Avatar
            name={person.name}
            email={null}
            color={person.color}
            className="size-14 text-lg"
          />
        ) : null}
        <h1 className="font-display text-title font-medium tracking-tight">
          {person
            ? `Chat with ${person.name}?`
            : problem
              ? "This link does not work"
              : "This is your own link"}
        </h1>
        <p className="text-fg-muted">
          {person
            ? "The chat is personal, outside any workspace. You see each other's name, not the e-mail address. You can block them later."
            : (problem ?? "Send it to someone you want to chat with.")}
        </p>
        <div className="flex gap-2">
          {person ? (
            <Button
              variant="primary"
              loading={accept.isPending}
              onClick={() => accept.mutate({ code })}
            >
              Accept and open the chat
            </Button>
          ) : null}
          <Link
            to="/personal"
            className={buttonVariants({
              variant: person ? "ghost" : "secondary",
            })}
          >
            {person ? "Not now" : "Personal chats"}
          </Link>
        </div>
      </div>
    </div>
  );
}
