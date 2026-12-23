import { Button, ConfirmButton, inputClasses } from "@soroi/ui";
import { useMutation, useSuspenseQuery } from "@tanstack/react-query";
import { shortStamp } from "~/features/clock/format";
import { usePersonalChange } from "~/features/personal/components/use-personal-change";
import { useSession } from "~/features/session/components/use-session";
import { CopyButton } from "~/features/webhooks/components/CopyButton";
import { useTRPC } from "~/platform/trpc-client";

export function InviteLink() {
  const trpc = useTRPC();
  const session = useSession();
  const { refresh, onError } = usePersonalChange();
  const { data: link } = useSuspenseQuery(
    trpc.personal.link.mine.queryOptions(),
  );
  const make = useMutation(
    trpc.personal.link.make.mutationOptions({ onSuccess: refresh, onError }),
  );
  const remove = useMutation(
    trpc.personal.link.remove.mutationOptions({ onSuccess: refresh, onError }),
  );
  return (
    <section className="flex flex-col gap-2">
      <h2 className="font-display text-base font-medium tracking-tight">
        Your invite link
      </h2>
      {link ? (
        <>
          <div className="flex items-center gap-2">
            <input
              readOnly
              value={link.url}
              aria-label="Your invite link"
              onFocus={(event) => event.target.select()}
              className={`${inputClasses} h-10`}
            />
            <CopyButton text={link.url} label="Copy the link" />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-fg-subtle text-caption">
              Anyone who opens it can start a chat with you, until{" "}
              {shortStamp(link.expiresAt, session.timeZone)}.
            </p>
            <div className="flex gap-1.5">
              <ConfirmButton
                size="sm"
                variant="ghost"
                confirmLabel="The old one stops. Make new"
                loading={make.isPending}
                onConfirm={() => make.mutate()}
              >
                New link
              </ConfirmButton>
              <Button
                size="sm"
                variant="ghost"
                loading={remove.isPending}
                onClick={() => remove.mutate()}
              >
                Turn off
              </Button>
            </div>
          </div>
        </>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-fg-muted text-sm">
            Send it to friends and family. They accept, and the chat opens. It
            works for 7 days.
          </p>
          <Button loading={make.isPending} onClick={() => make.mutate()}>
            Make a link
          </Button>
        </div>
      )}
    </section>
  );
}
