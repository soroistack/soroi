import { buttonClasses } from "~/ui/button-classes";
import { Link } from "~/ui/Link";

export function ErrorPage({
  status,
  message,
}: {
  status: number;
  message: string;
}) {
  return (
    <div className="mx-auto flex max-w-xl flex-col items-start gap-6 px-4 py-16 sm:py-24">
      <div className="flex flex-col gap-2">
        <p className="text-fg-subtle font-mono text-xs">{status}</p>
        <h1 className="font-display text-3xl font-medium tracking-tight break-words sm:text-4xl">
          {message}
        </h1>
      </div>
      <Link href="/" className={buttonClasses("primary", "md")}>
        Back to the board
      </Link>
    </div>
  );
}
