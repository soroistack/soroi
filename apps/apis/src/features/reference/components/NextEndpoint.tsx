import type { Outline } from "~/features/api-doc/outline";
import type { ReferenceBase } from "~/features/reference/reference-base";
import { ArrowRight } from "lucide-react";
import { ReferenceLink } from "~/features/reference/components/ReferenceLink";

export function NextEndpoint({
  base,
  outline,
  current,
}: {
  base: ReferenceBase;
  outline: Outline;
  current: string;
}) {
  const all = outline.groups.flatMap((group) => group.endpoints);
  const next = all[all.findIndex((item) => item.key === current) + 1];
  if (!next) return null;
  return (
    <ReferenceLink
      base={base}
      to={{ page: "endpoint", slug: next.slug }}
      className="text-fg-muted hover:text-fg flex min-h-11 w-fit max-w-full items-center gap-2 text-sm font-medium transition-colors duration-150"
    >
      <span className="truncate">{next.name ?? next.key}</span>
      <ArrowRight className="size-4 shrink-0" />
    </ReferenceLink>
  );
}
