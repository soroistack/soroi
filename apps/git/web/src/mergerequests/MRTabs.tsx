import type { PageOf } from "../app/types";
import { Link } from "../ui/Link";
import { mrUrl } from "../browse/urls";

export function MRTabs({ page }: { page: PageOf<"mergeRequest"> }) {
  const { repo } = page;
  const { tab, mergeRequest: mr, comments, commitCount, fileCount } = page.data;
  const tabs = [
    { id: "conversation", label: "Conversation", count: comments.length, href: mrUrl(repo, mr.number) },
    { id: "commits", label: "Commits", count: commitCount, href: mrUrl(repo, mr.number, "commits") },
    { id: "changes", label: "Files changed", count: fileCount, href: mrUrl(repo, mr.number, "changes") },
  ];
  return (
    <nav className="mt-5 flex gap-1 border-b border-line">
      {tabs.map((t) => (
        <Link
          key={t.id}
          href={t.href}
          className={`-mb-px flex h-9 items-center border-b-2 px-3 text-sm ${tab === t.id ? "border-accent font-medium text-fg" : "border-transparent text-muted hover:text-fg"}`}
        >
          {t.label}
          <span className="ml-1.5 rounded-md bg-hover px-1.5 text-xs leading-5 text-muted">{t.count}</span>
        </Link>
      ))}
    </nav>
  );
}
