import { soroiLogo } from "@soroi/suite";

import { openSuiteSwitcher } from "./open-switcher";

export function SuiteButton({ className = "" }: { className?: string }) {
  return (
    <button
      type="button"
      onClick={openSuiteSwitcher}
      title="Switch app (⌘K)"
      aria-label="Switch app"
      className={`grid size-8 shrink-0 place-items-center rounded-lg hover:opacity-85 ${className}`}
    >
      <img src={soroiLogo} alt="" className="size-7 rounded-md" />
    </button>
  );
}
