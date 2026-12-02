import type { MergeChoice, MergeItem } from "~/features/branches/branches";
import { Link } from "@tanstack/react-router";
import { isConflict } from "~/features/branches/branches";
import { TextDiff } from "~/features/translations/components/TextDiff";
import { Badge } from "~/ui/Badge";
import { cn } from "~/ui/class-names";

interface BranchTextRowProps {
  slug: string;
  // The branch the page belongs to. Key links open the sheet on it.
  branch: string;
  source: string;
  target: string;
  item: MergeItem;
  merged: boolean;
  choice: MergeChoice | undefined;
  onChoose: (choice: MergeChoice) => void;
}

const choiceClasses =
  "rounded-control text-caption flex cursor-pointer items-start gap-2 border px-3 py-2 has-checked:border-plasma/60 has-checked:bg-plasma/6";

export function BranchTextRow({
  slug,
  branch,
  source,
  target,
  item,
  merged,
  choice,
  onChoose,
}: BranchTextRowProps) {
  const conflict = !merged && isConflict(item);
  const name = `choice-${item.key}-${item.locale}`;

  return (
    <li
      className={cn(
        "flex flex-col gap-3 px-5 py-3 sm:flex-row sm:gap-6",
        conflict && !choice && "bg-danger/4",
      )}
    >
      <div className="flex shrink-0 flex-col gap-1 sm:w-56">
        <Link
          to="/p/$project"
          params={{ project: slug }}
          search={{
            branch: merged ? undefined : branch,
            key: item.key,
            q: item.key,
          }}
          className="text-caption hover:text-accent font-mono break-all"
        >
          {item.key}
        </Link>
        <span className="flex items-center gap-1.5">
          <Badge mono className="uppercase">
            {item.locale}
          </Badge>
          {conflict ? (
            <Badge tone="danger">
              {item.status === "deleted" ? `Deleted on ${target}` : "Conflict"}
            </Badge>
          ) : item.status === "same" && !merged ? (
            <Badge>{target} has it</Badge>
          ) : null}
        </span>
      </div>

      {conflict ? (
        <fieldset className="flex min-w-0 flex-1 flex-col gap-2 text-sm">
          <legend className="text-caption text-fg-muted mb-1">
            {item.status === "deleted"
              ? `${target} no longer has this key.`
              : `Both changed this text. Which one goes to ${target}?`}
          </legend>
          <label className={choiceClasses}>
            <input
              type="radio"
              name={name}
              checked={choice === "source"}
              onChange={() => onChoose("source")}
              className="accent-plasma mt-0.5"
            />
            <span className="min-w-0">
              <span className="text-2xs text-plasma block">
                {item.status === "deleted"
                  ? `Keep ${source}'s text, and add the key back`
                  : `Take ${source}'s text`}
              </span>
              <span className="break-words whitespace-pre-wrap">
                {item.source ?? "No text"}
              </span>
            </span>
          </label>
          <label className={choiceClasses}>
            <input
              type="radio"
              name={name}
              checked={choice === "target"}
              onChange={() => onChoose("target")}
              className="accent-plasma mt-0.5"
            />
            <span className="min-w-0">
              <span className="text-2xs text-fg-muted block">
                {item.status === "deleted"
                  ? "Leave the key deleted"
                  : `Keep ${target}'s text`}
              </span>
              <span className="break-words whitespace-pre-wrap">
                {item.status === "deleted"
                  ? "Deleted"
                  : (item.target ?? "No text")}
              </span>
            </span>
          </label>
          {item.status === "conflict" ? (
            <p className="text-2xs text-fg-subtle">
              Both started from: {item.base ?? "nothing (no text)"}
            </p>
          ) : null}
        </fieldset>
      ) : (
        <div className="min-w-0 flex-1 text-sm">
          <TextDiff
            before={merged ? item.base : item.target}
            after={item.source}
          />
        </div>
      )}
    </li>
  );
}
