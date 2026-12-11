import type { ReactNode } from "react";

export function PresenterButton({
  label,
  onClick,
  children,
}: {
  label: string;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={(event) => {
        event.stopPropagation();
        onClick();
      }}
      className="flex size-8 items-center justify-center rounded-full transition-colors hover:bg-white/15"
    >
      {children}
    </button>
  );
}
