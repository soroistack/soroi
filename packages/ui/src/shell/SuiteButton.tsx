import { soroiLogo } from "@soroi/suite";

import { openSuiteSwitcher } from "./open-switcher";
import { useUiText } from "../text/ui-text";

export function SuiteButton({ className = "" }: { className?: string }) {
  const text = useUiText();
  return (
    <button
      type="button"
      onClick={openSuiteSwitcher}
      title={text.switchAppShortcut}
      aria-label={text.switchApp}
      className={`grid size-8 shrink-0 place-items-center rounded-lg hover:opacity-85 ${className}`}
    >
      <img src={soroiLogo} alt="" className="size-7 rounded-md" />
    </button>
  );
}
