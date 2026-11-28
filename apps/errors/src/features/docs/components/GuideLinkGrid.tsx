import type { LinkProps } from "@tanstack/react-router";
import { Link } from "@tanstack/react-router";
import { GUIDE_GROUPS, GUIDES } from "~/features/docs/guides";

export function GuideLinkGrid({
  linkFor,
}: {
  linkFor: (guideId: string) => LinkProps;
}) {
  return (
    <div className="flex flex-col gap-6">
      {GUIDE_GROUPS.map((group) => (
        <section key={group} className="flex flex-col gap-2">
          <h2 className="text-caption text-fg-muted">{group}</h2>
          <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {GUIDES.filter((guide) => guide.group === group).map((guide) => (
              <li key={guide.id}>
                <Link
                  {...linkFor(guide.id)}
                  className="rounded-control border-line bg-surface hover:border-line-strong flex h-full flex-col gap-0.5 border px-4 py-3 transition-colors"
                >
                  <span className="font-medium">{guide.name}</span>
                  <span className="text-caption text-fg-muted">
                    {guide.summary}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
