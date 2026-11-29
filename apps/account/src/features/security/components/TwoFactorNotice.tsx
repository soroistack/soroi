import { Link } from "@tanstack/react-router";
import { ShieldCheck } from "lucide-react";
import { buttonVariants } from "~/ui/button-variants";

export function TwoFactorNotice() {
  return (
    <aside className="rounded-panel border-line bg-surface shadow-highlight flex flex-wrap items-center gap-4 border p-4">
      <ShieldCheck className="text-accent size-5 shrink-0" />
      <div className="flex min-w-0 flex-1 flex-col">
        <p className="text-sm font-medium">Turn on two-factor sign-in</p>
        <p className="text-fg-muted text-sm">
          A code from your phone keeps your account safe if your password leaks.
        </p>
      </div>
      <Link to="/security" className={buttonVariants({ size: "sm" })}>
        Set it up
      </Link>
    </aside>
  );
}
