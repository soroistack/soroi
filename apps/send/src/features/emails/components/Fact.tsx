import type { ReactNode } from "react";

export function Fact({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <div className="flex min-w-0 flex-col">
      <dt className="text-caption text-fg-subtle">{label}</dt>
      <dd className="text-sm wrap-break-word">{children}</dd>
    </div>
  );
}
