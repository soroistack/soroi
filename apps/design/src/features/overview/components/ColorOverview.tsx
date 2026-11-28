import type { DesignDocument } from "~/features/design/design";
import type { ColorUse } from "~/features/overview/overview";
import { TriangleAlert } from "lucide-react";
import { CopyChip } from "~/features/dev-mode/components/CopyChip";
import { tokenizeColorOps } from "~/features/overview/overview";
import { useApplyOps } from "~/features/overview/use-apply-ops";
import { Button } from "~/ui/Button";
import { cn } from "~/ui/class-names";
import { inputClasses } from "~/ui/input-classes";

// Every color in use as a card: the swatch, the hex, and the classes to copy.
export function ColorOverview({
  slug,
  doc,
  colors,
}: {
  slug: string;
  doc: DesignDocument;
  colors: ColorUse[];
}) {
  const apply = useApplyOps(slug);
  return (
    <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
      {colors.map((color) => (
        <li
          key={color.token ?? color.value}
          className={cn(
            "bg-surface flex flex-col overflow-hidden rounded-2xl border",
            color.token ? "border-line" : "border-warn/50",
          )}
        >
          <div
            className="border-line h-20 border-b"
            style={{ background: color.value }}
          />
          <div className="flex flex-col gap-2 p-3">
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-fg truncate font-mono text-sm font-medium">
                {color.token ? `$${color.token}` : color.value}
              </span>
              <span className="text-fg-subtle text-2xs shrink-0 tabular-nums">
                {color.uses === 1 ? "1 use" : `${color.uses} uses`}
              </span>
            </div>
            {color.token ? (
              <div className="flex flex-wrap gap-1">
                <CopyChip value={color.value} />
                <CopyChip value={`bg-${color.token}`} />
                <CopyChip value={`text-${color.token}`} />
                <CopyChip value={`border-${color.token}`} />
              </div>
            ) : (
              <form
                className="flex flex-col gap-2"
                onSubmit={(event) => {
                  event.preventDefault();
                  const name = String(
                    new FormData(event.currentTarget).get("name") ?? "",
                  ).trim();
                  if (!/^[a-z][a-z0-9-]*$/.test(name)) return;
                  apply.mutate({
                    project: slug,
                    ops: tokenizeColorOps(doc, color.value, name),
                  });
                }}
              >
                <span className="text-warn text-2xs flex items-center gap-1">
                  <TriangleAlert className="size-3" />
                  Not a token, so code gets bg-[{color.value}]
                </span>
                <div className="flex gap-1.5">
                  <input
                    name="name"
                    aria-label={`Token name for ${color.value}`}
                    placeholder="token-name"
                    className={cn(
                      inputClasses,
                      "h-8 min-w-0 flex-1 px-2 font-mono text-xs",
                    )}
                  />
                  <Button size="sm" type="submit" loading={apply.isPending}>
                    Make token
                  </Button>
                </div>
              </form>
            )}
          </div>
        </li>
      ))}
    </ul>
  );
}
