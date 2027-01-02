import type { HeroScene } from "~/features/landing/hero-script";
import { TERMINAL } from "~/features/landing/hero-script";

export function HeroTerminal({ scene }: { scene: HeroScene }) {
  return (
    <div className="rounded-panel bg-term text-term-fg shadow-menu flex flex-col overflow-hidden p-5 font-mono text-xs leading-7">
      {TERMINAL.map((line, index) => (
        <span
          key={line}
          data-on={index < scene.terminal || undefined}
          className={`git-step whitespace-pre ${line.startsWith("$") ? "" : "text-term-muted"}`}
        >
          {line}
        </span>
      ))}
    </div>
  );
}
