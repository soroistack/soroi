import { useState } from "react";
import { setTheme, type Theme } from "../app/theme";
import { FormError } from "../ui/FormError";
import { SectionHeader } from "../ui/SectionHeader";
import { ThemePreview } from "./ThemePreview";

const options: { id: Theme; label: string; hint: string }[] = [
  { id: "system", label: "Same as system", hint: "Follows the light or dark setting of your device." },
  { id: "light", label: "Light", hint: "Always light." },
  { id: "dark", label: "Dark", hint: "Always dark." },
];

export function AppearanceSection({ theme }: { theme: Theme }) {
  const [current, setCurrent] = useState(theme);
  const [error, setError] = useState("");
  async function pick(t: Theme) {
    setCurrent(t);
    setError("");
    try {
      await setTheme(t);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save the theme");
    }
  }
  return (
    <section>
      <SectionHeader title="Appearance" description="Saved to your account, so it follows you to every device." />
      <div className="grid gap-3 sm:grid-cols-3">
        {options.map((o) => (
          <label
            key={o.id}
            className={`cursor-pointer rounded-panel border bg-surface p-3 shadow-highlight transition-colors has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent ${current === o.id ? "border-accent/70 ring-1 ring-accent/50" : "border-line hover:border-line-strong"}`}
          >
            <ThemePreview id={o.id} />
            <span className="mt-3 flex items-center gap-2 px-1 text-sm font-medium">
              <input
                type="radio"
                name="theme"
                aria-label={o.label}
                aria-describedby={`theme-hint-${o.id}`}
                checked={current === o.id}
                onChange={() => pick(o.id)}
                className="size-4 cursor-pointer accent-accent focus-visible:outline-none"
              />
              {o.label}
            </span>
            <span id={`theme-hint-${o.id}`} className="mt-1 block px-1 text-xs text-fg-muted">
              {o.hint}
            </span>
          </label>
        ))}
      </div>
      <div className="mt-3">
        <FormError message={error} />
      </div>
    </section>
  );
}
