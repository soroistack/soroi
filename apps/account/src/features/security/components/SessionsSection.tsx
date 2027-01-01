import { useState } from "react";
import { useRouter } from "@tanstack/react-router";
import { toast } from "sonner";
import { SessionRow } from "~/features/security/components/SessionRow";
import {
  revokeOtherSessions,
  revokeSession,
} from "~/features/security/functions";
import { authMessage } from "~/ui/auth-message";
import { ConfirmButton } from "~/ui/ConfirmButton";
import { Section } from "~/ui/Section";

const FIRST = 6;

type Session = Parameters<typeof SessionRow>[0]["session"];

export function SessionsSection({
  sessions,
  tokenCount,
  now,
}: {
  sessions: Session[];
  tokenCount: number;
  now: Date;
}) {
  const router = useRouter();
  const [showAll, setShowAll] = useState(false);
  const others =
    sessions.filter((session) => !session.current).length + tokenCount;
  const shown = showAll ? sessions : sessions.slice(0, FIRST);

  async function revoke(id: string) {
    const result = await revokeSession({ data: { id } });
    if (!result.ok) return void toast.error(authMessage(result.error));
    toast.success("Signed out that device");
    await router.invalidate();
  }

  return (
    <Section
      title="Signed-in devices"
      description="Each browser where you are signed in. Signing one out ends its session in every Soroi app. Signing out the others also signs out your phone and desktop apps."
      actions={
        others > 0 ? (
          <ConfirmButton
            size="sm"
            confirmLabel={`Sign out ${others} ${others === 1 ? "device" : "devices"}`}
            onConfirm={async () => {
              const result = await revokeOtherSessions();
              if (!result.ok)
                return void toast.error(authMessage(result.error));
              toast.success("Signed out every other device");
              await router.invalidate();
            }}
          >
            Sign out other devices
          </ConfirmButton>
        ) : null
      }
    >
      <ul className="divide-line flex flex-col divide-y">
        {shown.map((session) => (
          <SessionRow
            key={session.id}
            session={session}
            now={now}
            onRevoke={revoke}
          />
        ))}
      </ul>
      {sessions.length > FIRST ? (
        <button
          type="button"
          onClick={() => setShowAll((value) => !value)}
          className="text-fg-muted hover:text-fg hover:bg-raised/40 rounded-b-panel cursor-pointer px-5 py-3 text-left text-sm transition-colors"
        >
          {showAll ? "Show fewer" : `Show all ${sessions.length} devices`}
        </button>
      ) : null}
    </Section>
  );
}
