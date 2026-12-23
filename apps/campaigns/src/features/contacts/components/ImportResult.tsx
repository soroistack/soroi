import { buttonVariants } from "@soroi/ui";
import { Link } from "@tanstack/react-router";

const EXAMPLES = 5;

export function ImportResult({
  result,
}: {
  result: {
    added: number;
    updated: number;
    blocked: number;
    noConsent: number;
    invalid: string[];
  };
}) {
  const { invalid } = result;
  const lines = [
    `${result.added} new`,
    result.updated ? `${result.updated} known, filled in` : "",
    result.blocked
      ? `${result.blocked} unsubscribed or bounced before, and still get no mail`
      : "",
    result.noConsent ? `${result.noConsent} in the file without consent` : "",
    invalid.length
      ? `${invalid.length} left out, not an e-mail address: ${invalid
          .slice(0, EXAMPLES)
          .map((item) => item || "empty")
          .join(", ")}${invalid.length > EXAMPLES ? " and more" : ""}`
      : "",
  ].filter(Boolean);
  return (
    <section className="flex flex-col items-start gap-4">
      <h2 className="text-base font-semibold">Imported</h2>
      <ul className="flex flex-col gap-1">
        {lines.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
      <Link
        to="/contacts"
        search={{ offset: 0 }}
        className={buttonVariants({ variant: "primary" })}
      >
        See the contacts
      </Link>
    </section>
  );
}
