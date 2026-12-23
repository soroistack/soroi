import type { DemoItem } from "~/features/landing/demo-team";
import { KindIcon } from "~/features/items/components/KindIcon";
import { revokedAt } from "~/features/landing/demo-team";
import { Badge } from "~/ui/Badge";
import { formatRelative } from "~/ui/format-relative";

// A row of the rotation list: the secret, the age of its value and how often the person opened it.
export function SecretLine({
  item,
  counted,
}: {
  item: DemoItem;
  counted: boolean;
}) {
  return (
    <>
      <KindIcon kind={item.data.kind} />
      <div className="flex min-w-0 flex-1 flex-col">
        <span className="truncate font-medium">{item.data.name}</span>
        <span className="text-fg-subtle text-caption truncate">
          <span className="max-sm:hidden">{item.project.name} · </span>
          value from {formatRelative(item.valueChangedAt, revokedAt)}
        </span>
      </div>
      <span data-here={counted || undefined} className="secrets-count">
        {item.opened > 0 ? (
          <Badge tone="draft">Opened {item.opened}×</Badge>
        ) : (
          <Badge>Never opened</Badge>
        )}
      </span>
    </>
  );
}
