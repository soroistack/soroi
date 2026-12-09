import { useSuspenseQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ShieldCheck } from "lucide-react";
import { useT } from "~/features/i18n/use-t";
import { useTRPC } from "~/platform/trpc-client";

// One quiet line: what Dokkr patched by itself this week, and what waits for a confirm.
export function PatchActivityNote({
  readyHref = true,
}: {
  // Off on the vulnerabilities page, which lists the ready patches right below.
  readyHref?: boolean;
}) {
  const t = useT();
  const trpc = useTRPC();
  const { data } = useSuspenseQuery(trpc.patching.overview.queryOptions());
  const ready = data.ready.length;
  if (data.appliedThisWeek === 0 && ready === 0) return null;
  const readyText = `${ready} ${ready === 1 ? "patch" : "patches"} ready to confirm`;

  return (
    <p className="text-fg-muted flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
      <ShieldCheck aria-hidden className="text-ion size-4" />
      {data.appliedThisWeek > 0 ? (
        <Link
          to="/audit"
          search={{ type: "patch.applied" }}
          className="hover:text-fg underline-offset-4 hover:underline"
        >
          {data.appliedThisWeek}{" "}
          {data.appliedThisWeek === 1 ? "patch" : "patches"}{" "}
          {t("patching.patchActivityNote.appliedAutomaticallyThisWeek")}
        </Link>
      ) : (
        <span>{t("patching.patchActivityNote.noPatchesNeededThis")}</span>
      )}
      {ready > 0 ? (
        <>
          <span aria-hidden className="text-fg-subtle">
            ·
          </span>
          {readyHref ? (
            <Link
              to="/vulnerabilities"
              className="text-plasma underline-offset-4 hover:underline"
            >
              {readyText}
            </Link>
          ) : (
            <span className="text-plasma">{readyText}</span>
          )}
        </>
      ) : null}
    </p>
  );
}
