import { useRouter } from "@tanstack/react-router";
import { toast } from "sonner";
import { TokenRow } from "~/features/security/components/TokenRow";
import { revokeToken } from "~/features/security/functions";
import { authMessage } from "~/ui/auth-message";
import { Section } from "~/ui/Section";

type Token = Parameters<typeof TokenRow>[0]["token"];

export function TokensSection({
  tokens,
  now,
}: {
  tokens: Token[];
  now: Date;
}) {
  const router = useRouter();

  async function revoke(id: string) {
    const result = await revokeToken({ data: { id } });
    if (!result.ok) return void toast.error(authMessage(result.error));
    toast.success("Revoked. That app is signed out.");
    await router.invalidate();
  }

  return (
    <Section
      title="Phone and desktop apps"
      description="Each Soroi phone or desktop app you signed in to holds a token. Revoking one signs that app out at once."
    >
      {tokens.length > 0 ? (
        <ul className="divide-line flex flex-col divide-y">
          {tokens.map((token) => (
            <TokenRow
              key={token.id}
              token={token}
              now={now}
              onRevoke={revoke}
            />
          ))}
        </ul>
      ) : (
        <p className="text-fg-muted px-5 py-4 text-sm">
          No phone or desktop app is signed in.
        </p>
      )}
    </Section>
  );
}
