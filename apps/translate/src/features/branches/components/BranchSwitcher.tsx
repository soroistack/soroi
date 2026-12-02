import { useSuspenseQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { ChevronDown, GitBranch } from "lucide-react";
import { MAIN_BRANCH } from "~/features/branches/branches";
import { useTRPC } from "~/platform/trpc-client";
import { cn } from "~/ui/class-names";
import { inputClasses } from "~/ui/input-classes";

const MANAGE = "\u0000manage";

interface BranchSwitcherProps {
  slug: string;
  // Null for main.
  branch: string | null;
  disabled: boolean;
}

export function BranchSwitcher({
  slug,
  branch,
  disabled,
}: BranchSwitcherProps) {
  const trpc = useTRPC();
  const navigate = useNavigate();
  const { data: branches } = useSuspenseQuery(
    trpc.branches.list.queryOptions({ project: slug }),
  );
  const open = branches.filter((row) => !row.mergedAt);
  // A merged branch stays viewable from its own page, so it shows here while open in the sheet.
  const current = branches.find((row) => row.name === branch);

  function pick(value: string) {
    if (value === MANAGE) {
      void navigate({ to: "/p/$project/branches", params: { project: slug } });
      return;
    }
    void navigate({
      to: "/p/$project",
      params: { project: slug },
      search: (prev) => ({
        ...prev,
        branch: value === MAIN_BRANCH ? undefined : value,
        changed: undefined,
        limit: undefined,
      }),
    });
  }

  return (
    <div className="relative shrink-0">
      <GitBranch
        className={cn(
          "pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2",
          branch ? "text-plasma" : "text-fg-subtle",
        )}
      />
      <select
        aria-label="Branch"
        value={branch ?? MAIN_BRANCH}
        disabled={disabled}
        title={disabled ? "Save or discard your changes first." : undefined}
        onChange={(event) => pick(event.currentTarget.value)}
        className={cn(
          inputClasses,
          "h-9 w-auto max-w-44 cursor-pointer appearance-none pr-9 pl-9 font-mono disabled:cursor-not-allowed sm:max-w-60",
          branch && "border-plasma/50 text-plasma",
        )}
      >
        <option value={MAIN_BRANCH}>main</option>
        {open.map((row) => (
          <option key={row.name} value={row.name}>
            {row.name}
          </option>
        ))}
        {current?.mergedAt ? (
          <option value={current.name}>{current.name} (merged)</option>
        ) : null}
        <option value={MANAGE}>Branches…</option>
      </select>
      <ChevronDown className="text-fg-subtle pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2" />
    </div>
  );
}
