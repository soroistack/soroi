import { Link } from "@tanstack/react-router";
import { useT } from "~/features/i18n/use-t";

export function Wordmark() {
  const t = useT();
  return (
    <Link
      to="/"
      className="group rounded-control flex items-center gap-2.5"
      aria-label={t("shell.wordmark.soroiDeployOverview")}
    >
      <span aria-hidden className="relative grid size-7 place-items-center">
        <span className="border-ion/50 absolute inset-0 rounded-full border" />
        <span className="absolute inset-0 animate-[spin_9s_linear_infinite] motion-reduce:animate-none">
          <span className="bg-flare absolute -top-[2.5px] left-1/2 size-[5px] -translate-x-1/2 rounded-full shadow-[0_0_6px_var(--color-flare)]" />
        </span>
        <span className="bg-ion size-2 rounded-full shadow-[0_0_10px_var(--color-ion)]" />
      </span>
      <span className="font-display text-fg text-[1.0625rem] font-medium tracking-tight">
        Soroi Deploy
      </span>
    </Link>
  );
}
