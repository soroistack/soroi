import type { SelectHTMLAttributes } from "react";
import { inputClasses } from "~/ui/input-classes";

// The native arrow ignores padding and sits on the rounded border, so the select draws its own chevron.
// The 24px wide image puts the chevron 12px from the right edge, like the text on the left. Its grey suits both themes.
const chevron =
  "appearance-none bg-right bg-no-repeat bg-[url('data:image/svg+xml,%3Csvg%20xmlns=%22http://www.w3.org/2000/svg%22%20width=%2224%22%20height=%2216%22%20fill=%22none%22%20stroke=%22%236f7c8b%22%20stroke-width=%221.5%22%20stroke-linecap=%22round%22%20stroke-linejoin=%22round%22%3E%3Cpath%20d=%22M4%206l4%204%204-4%22/%3E%3C/svg%3E')]";

export function Select({
  className = "",
  ...rest
}: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      className={`h-10 max-w-full cursor-pointer pr-8 ${chevron} ${inputClasses} ${className}`}
      {...rest}
    />
  );
}
