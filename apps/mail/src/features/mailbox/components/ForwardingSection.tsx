import { useSuspenseQuery } from "@tanstack/react-query";
import { shortStamp } from "~/features/clock/format";
import { ConfirmForwarding } from "~/features/mailbox/components/ConfirmForwarding";
import { CopyField } from "~/features/mailbox/components/CopyField";
import { SettingsSection } from "~/features/mailbox/components/SettingsSection";
import { useBox } from "~/features/mailbox/components/use-box";
import { useSession } from "~/features/session/components/use-session";
import { useTRPC } from "~/platform/trpc-client";

export function ForwardingSection() {
  const trpc = useTRPC();
  const box = useBox();
  const { timeZone } = useSession();
  const { data: setup } = useSuspenseQuery(
    trpc.mailbox.setup.queryOptions({ box }),
  );
  return (
    <SettingsSection
      title="New mail"
      text="Gmail sends a copy of every new mail to this address. Keep it secret: anyone who knows it can write to you past Gmail's spam filter."
    >
      <CopyField label="Your forwarding address" value={setup.inboundAddress} />
      {setup.forwarding ? (
        <ConfirmForwarding forwarding={setup.forwarding} />
      ) : (
        <ul className="text-fg-muted flex list-disc flex-col gap-1 pl-5 text-sm">
          <li>
            On a computer, open{" "}
            <a
              href="https://mail.google.com/mail/u/0/#settings/fwdandpop"
              target="_blank"
              rel="noreferrer"
              className="text-accent hover:text-fg underline underline-offset-2 transition-colors"
            >
              Forwarding in Gmail&apos;s settings
            </a>
            .
          </li>
          <li>Press Add a forwarding address and paste the address above.</li>
          <li>
            Gmail sends a confirmation here. This page shows it as soon as it
            comes.
          </li>
          <li>
            Back in Gmail, reload the page, pick Forward a copy of incoming
            mail, and save.
          </li>
        </ul>
      )}
      <p className="text-fg-subtle text-sm">
        {setup.lastInboundAt
          ? `Last mail came ${shortStamp(setup.lastInboundAt, timeZone)}.`
          : "No mail has come yet."}{" "}
        Gmail does not forward spam.
      </p>
    </SettingsSection>
  );
}
