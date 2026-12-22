import { appLogos } from "@soroi/suite";
import { Button } from "@soroi/ui";
import { useMutation } from "@tanstack/react-query";
import { accountLoginUrl, accountSignupUrl } from "~/platform/account-links";
import { useTRPC } from "~/platform/trpc-client";

type Link = {
  groupName: string;
  personName: string;
  invitedBy: string;
  joinedGroupId: string | null;
};

// Where an invite link from the phone or the web app opens. email is null for a signed-out visitor.
export function JoinPage({
  token,
  email,
  link,
}: {
  token: string;
  email: string | null;
  link: Link | null;
}) {
  const trpc = useTRPC();
  const open = (groupId: string) => window.location.assign(`/g/${groupId}`);
  const join = useMutation(
    trpc.invites.join.mutationOptions({
      onSuccess: ({ groupId }) => open(groupId),
    }),
  );
  const here = `/join/${token}`;

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-6 px-4 py-16">
      <img src={appLogos.split} alt="" className="size-10" />
      <div className="flex flex-col gap-2">
        <h1 className="font-display text-title font-medium tracking-tight">
          {!link
            ? "This invite link does not work any more"
            : link.joinedGroupId
              ? `You are already in ${link.groupName}`
              : `Join ${link.groupName}`}
        </h1>
        {!link ? (
          <p className="text-fg-muted">
            Someone used it, or it is older than 7 days. Ask your friend for a
            new one.
          </p>
        ) : link.joinedGroupId ? (
          <p className="text-fg-muted">This link is for {link.personName}.</p>
        ) : (
          <p className="text-fg-muted">
            {link.invitedBy} shares costs with you on Soroi Split. You join as{" "}
            <strong className="text-fg">{link.personName}</strong> and see the
            expenses and your balance.
            {email ? (
              <>
                {" "}
                Your account is <strong className="text-fg">{email}</strong>.
              </>
            ) : null}
          </p>
        )}
      </div>
      {!link ? null : link.joinedGroupId ? (
        <Button onClick={() => open(link.joinedGroupId!)}>
          Open the group
        </Button>
      ) : email ? (
        <div className="flex flex-col gap-2">
          <Button
            variant="primary"
            loading={join.isPending}
            onClick={() => join.mutate({ token })}
          >
            Join the group
          </Button>
          {join.error ? (
            <p role="alert" className="text-danger text-sm">
              {join.error.message}
            </p>
          ) : null}
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          <Button
            variant="primary"
            onClick={() => window.location.assign(accountSignupUrl(here))}
          >
            Make a free account
          </Button>
          <Button onClick={() => window.location.assign(accountLoginUrl(here))}>
            I have an account
          </Button>
        </div>
      )}
    </main>
  );
}
