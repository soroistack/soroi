import { Button } from "./Button";

export function NavBar({ compact = false }: { compact?: boolean }) {
  return (
    <header className="flex items-center justify-between gap-6 px-6 py-5 lg:px-16">
      <a className="font-display text-2xl font-semibold tracking-tight">
        Kalda
      </a>
      {compact ? (
        <span className="bg-moss-50 text-moss-600 rounded-full px-3 py-1 text-xs font-semibold">
          Open until 18:00
        </span>
      ) : (
        <nav className="flex items-center gap-8 text-sm">
          <a>Bread</a>
          <a>Market stall</a>
          <a>Visit</a>
          <Button>Pre-order for tomorrow</Button>
        </nav>
      )}
    </header>
  );
}
