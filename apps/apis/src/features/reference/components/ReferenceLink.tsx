import type { ReactNode } from "react";
import type { ReferenceBase } from "~/features/reference/reference-base";
import { Link } from "@tanstack/react-router";

export type ReferenceTarget =
  | { page: "overview" }
  | { page: "endpoint"; slug: string }
  | { page: "guide"; id: string };

export function ReferenceLink({
  base,
  to,
  className,
  onClick,
  children,
}: {
  base: ReferenceBase;
  to: ReferenceTarget;
  className?: string;
  onClick?: () => void;
  children: ReactNode;
}) {
  const shared = { className, onClick, activeOptions: { exact: true } };
  if (base.kind === "team") {
    const { projectId } = base;
    if (to.page === "overview")
      return (
        <Link {...shared} to="/p/$projectId" params={{ projectId }}>
          {children}
        </Link>
      );
    if (to.page === "endpoint")
      return (
        <Link
          {...shared}
          to="/p/$projectId/e/$endpoint"
          params={{ projectId, endpoint: to.slug }}
        >
          {children}
        </Link>
      );
    return (
      <Link
        {...shared}
        to="/p/$projectId/guides/$flowId"
        params={{ projectId, flowId: to.id }}
      >
        {children}
      </Link>
    );
  }
  const { slug } = base;
  if (to.page === "overview")
    return (
      <Link {...shared} to="/$slug" params={{ slug }}>
        {children}
      </Link>
    );
  if (to.page === "endpoint")
    return (
      <Link
        {...shared}
        to="/$slug/$endpoint"
        params={{ slug, endpoint: to.slug }}
      >
        {children}
      </Link>
    );
  return (
    <Link
      {...shared}
      to="/$slug/guides/$flowId"
      params={{ slug, flowId: to.id }}
    >
      {children}
    </Link>
  );
}
