import type { DesignDocument } from "~/features/design/design";
import type { TypeUse } from "~/features/overview/overview";
import { tokenizeTypeOps } from "~/features/overview/overview";
import { useApplyOps } from "~/features/overview/use-apply-ops";
import { Button } from "~/ui/Button";
import { cn } from "~/ui/class-names";
import { inputClasses } from "~/ui/input-classes";

export function TypeOverview({
  slug,
  doc,
  type,
}: {
  slug: string;
  doc: DesignDocument;
  type: TypeUse[];
}) {
  const apply = useApplyOps(slug);
  return (
    <ul className="divide-line border-line rounded-panel bg-surface divide-y border">
      {type.map((use) => (
        <li
          key={use.key}
          className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3"
        >
          <span
            className="text-fg min-w-0 flex-1 truncate"
            style={{
              fontFamily: `"${use.fontFamily}"`,
              fontSize: Math.min(use.fontSize, 40),
              fontWeight: use.fontWeight,
              lineHeight: 1.2,
            }}
          >
            {use.token ?? use.fontFamily}
          </span>
          <span className="text-fg-subtle font-mono text-xs">
            {use.fontFamily} {use.fontSize}/{use.lineHeight} {use.fontWeight}
          </span>
          <span className="text-fg-subtle text-caption tabular-nums">
            {use.uses === 1 ? "1 use" : `${use.uses} uses`}
          </span>
          {use.token ? null : (
            <form
              className="flex items-center gap-2"
              onSubmit={(event) => {
                event.preventDefault();
                const name = String(
                  new FormData(event.currentTarget).get("name") ?? "",
                ).trim();
                if (!/^[a-z][a-z0-9-]*$/.test(name)) return;
                apply.mutate({
                  project: slug,
                  ops: tokenizeTypeOps(doc, use, name),
                });
              }}
            >
              <input
                name="name"
                aria-label={`Style name for ${use.key}`}
                placeholder="style-name"
                className={cn(inputClasses, "h-8 w-32 font-mono text-xs")}
              />
              <Button size="sm" type="submit" loading={apply.isPending}>
                Make style
              </Button>
            </form>
          )}
        </li>
      ))}
    </ul>
  );
}
