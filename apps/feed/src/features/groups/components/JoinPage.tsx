import { Button } from "@soroi/ui";
import {
  useMutation,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query";
import { getRouteApi, Link, useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import { useTRPC } from "~/platform/trpc-client";

const route = getRouteApi("/_app/join/$token");

function who(people: string[], count: number) {
  if (!people.length) return "Nobody is in it yet.";
  const rest = count - people.length;
  const names =
    rest > 0
      ? `${people.join(", ")} and ${rest} more`
      : people.length > 1
        ? `${people.slice(0, -1).join(", ")} and ${people.at(-1)}`
        : people[0];
  return `${names} share memes, videos and links here.`;
}

export function JoinPage() {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const { token } = route.useParams();
  const { data: invite } = useSuspenseQuery(
    trpc.groups.invite.queryOptions({ token }),
  );
  const join = useMutation(
    trpc.groups.join.mutationOptions({
      onSuccess: async ({ groupId }) => {
        await queryClient.invalidateQueries(trpc.groups.list.queryFilter());
        void navigate({ to: "/", search: { group: groupId } });
      },
      onError: (error) => toast.error(error.message),
    }),
  );

  return (
    <div className="flex min-h-0 flex-1 items-start justify-center overflow-y-auto px-4 py-16">
      <div className="rounded-panel bg-surface flex w-full max-w-md flex-col items-start gap-4 p-6">
        <span className="text-fg-subtle text-caption">
          You are invited to a group
        </span>
        <h1 className="font-display text-title font-medium tracking-tight">
          {invite.name}
        </h1>
        <p className="text-fg-muted">
          {who(invite.people, invite.memberCount)}
        </p>
        {invite.isMember ? (
          <Link
            to="/"
            search={{ group: invite.groupId }}
            className="bg-accent text-accent-ink shadow-button rounded-control inline-flex h-10 items-center px-4 text-sm font-medium"
          >
            You are in. Open the feed
          </Link>
        ) : (
          <Button
            variant="primary"
            disabled={join.isPending}
            onClick={() => join.mutate({ token })}
          >
            Join {invite.name}
          </Button>
        )}
      </div>
    </div>
  );
}
