import type { HeroScene } from "~/features/landing/hero-script";

const SHORTCUTS = [
  { id: "new", keys: ["C"], name: "New issue" },
  { id: "create", keys: ["Ctrl", "Shift", "Enter"], name: "Create and stay" },
] as const;

// The shortcuts of the demo. The one in use lights up.
export function HeroKeys({ pressed }: { pressed: HeroScene["pressed"] }) {
  return (
    <ul className="text-fg-muted mt-4 flex items-center gap-6 text-sm max-sm:hidden">
      {SHORTCUTS.map((shortcut) => (
        <li key={shortcut.id} className="flex items-center gap-1.5">
          {shortcut.keys.map((key) => (
            <kbd
              key={key}
              data-pressed={pressed === shortcut.id || undefined}
              className="issues-key rounded-chip bg-raised inline-flex h-7 min-w-7 items-center justify-center px-2 font-mono text-xs"
            >
              {key}
            </kbd>
          ))}
          <span className="ml-1">{shortcut.name}</span>
        </li>
      ))}
    </ul>
  );
}
