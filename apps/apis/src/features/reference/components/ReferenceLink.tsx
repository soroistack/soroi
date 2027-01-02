import type { ReactNode } from "react";
import type {
  ReferenceBase,
  ReferenceTarget,
} from "~/features/reference/reference-base";
import { SiteLink } from "~/features/reference/components/SiteLink";
import { SoroiLink } from "~/features/reference/components/SoroiLink";

export function ReferenceLink({
  base,
  ...link
}: {
  base: ReferenceBase;
  to: ReferenceTarget;
  className?: string;
  onClick?: () => void;
  children: ReactNode;
}) {
  return base.kind === "site" ? (
    <SiteLink current={base.current} {...link} />
  ) : (
    <SoroiLink base={base} {...link} />
  );
}
