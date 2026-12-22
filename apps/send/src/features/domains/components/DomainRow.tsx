import type { DomainView } from "~/features/domains/server/service";
import { Link } from "@tanstack/react-router";
import { DomainState } from "~/features/domains/components/DomainState";

export function DomainRow({ item }: { item: DomainView }) {
  return (
    <li>
      <Link
        to="/domains/$domainId"
        params={{ domainId: item.id }}
        className="hover:bg-raised/70 rounded-control flex items-center justify-between gap-4 px-3 py-3 transition-colors"
      >
        <span className="truncate text-sm font-medium">{item.name}</span>
        <DomainState confirmed={Boolean(item.confirmedAt)} />
      </Link>
    </li>
  );
}
