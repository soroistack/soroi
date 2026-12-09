import type { SuiteLink } from "@soroi/suite";
import { useUiText } from "../text/ui-text";

export function SwitcherOption({
  link,
  active,
  onHover,
}: {
  link: SuiteLink;
  active: boolean;
  onHover: () => void;
}) {
  const text = useUiText();
  return (
    <li role="option" aria-selected={active} id={`soroi-switch-${link.id}`}>
      <a
        href={link.href}
        onMouseMove={onHover}
        className={`flex items-center gap-3 rounded-lg px-2.5 py-2 ${active ? "bg-raised" : ""}`}
      >
        <img src={link.logo} alt="" className="size-7 shrink-0 rounded-md" />
        <span className="min-w-0 flex-1 truncate">
          <span className="text-fg font-medium">{link.name}</span>
          <span className="text-fg-subtle ml-2 text-sm">{link.job}</span>
        </span>
        {link.current ? (
          <span className="text-fg-subtle text-xs">{text.youAreHere}</span>
        ) : (
          active && <span className="text-fg-subtle font-mono text-xs">↵</span>
        )}
      </a>
    </li>
  );
}
