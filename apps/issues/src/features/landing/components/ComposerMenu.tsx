import type { ReactNode } from "react";
import { popupClasses } from "~/ui/popup-classes";

// The look of an open picker menu, with the pointer on one item.
export function ComposerMenu({
  title,
  items,
  picked,
}: {
  title: string;
  items: { id: string; name: string; icon: ReactNode }[];
  picked: string;
}) {
  return (
    <span
      className={`${popupClasses} animate-pop-in absolute bottom-full left-0 mb-1.5 flex w-52 flex-col sm:top-full sm:bottom-auto sm:mt-1.5 sm:mb-0`}
    >
      <span className="text-fg-subtle px-2.5 pt-1.5 pb-1 text-xs">{title}</span>
      {items.map((item) => (
        <span
          key={item.id}
          className={`rounded-chip flex min-h-8 items-center gap-2.5 px-2.5 ${item.id === picked ? "bg-raised text-fg" : "text-fg-muted"}`}
        >
          {item.icon}
          {item.name}
        </span>
      ))}
    </span>
  );
}
