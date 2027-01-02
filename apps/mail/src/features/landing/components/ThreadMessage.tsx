import type { ReactNode } from "react";
import { Avatar } from "@soroi/ui";

export function ThreadMessage({
  name,
  address,
  at,
  children,
}: {
  name: string;
  address: string;
  at: string;
  children: ReactNode;
}) {
  return (
    <article className="flex flex-col gap-3">
      <p className="flex items-center gap-3 text-sm">
        <Avatar name={name} email={address} className="size-8 shrink-0" />
        <span className="min-w-0 truncate">
          <span className="font-medium">{name}</span>{" "}
          <span className="text-fg-subtle">{address}</span>
        </span>
        <span className="text-fg-subtle text-2xs ml-auto shrink-0 font-mono">
          {at}
        </span>
      </p>
      <div className="text-mail flex flex-col gap-3 wrap-anywhere whitespace-pre-wrap sm:pl-11">
        {children}
      </div>
    </article>
  );
}
