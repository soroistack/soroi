import type { ReactNode } from "react";

export function Button({
  children,
  wide = false,
  onClick,
}: {
  children: ReactNode;
  wide?: boolean;
  onClick?: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`${wide ? "h-14 w-full text-lg" : "h-13 px-7 text-lg"} rounded-(--corner) bg-(--leaf) font-semibold text-(--cream) transition-opacity duration-150 hover:opacity-85`}
    >
      {children}
    </button>
  );
}
