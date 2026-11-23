import { useState } from "react";
import { setTheme, type Theme } from "../app/theme";
import { FormError } from "../ui/FormError";
import { SectionHeader } from "../ui/SectionHeader";

const options: { id: Theme; label: string; hint: string }[] = [
  { id: "system", label: "Same as system", hint: "Follows the light or dark setting of your device." },
  { id: "light", label: "Light", hint: "Always light." },
  { id: "dark", label: "Dark", hint: "Always dark." },
];

// Preview draws a tiny page in the theme's colors. "system" shows both halves.
function Preview({ id }: { id: Theme }) {
  const light = { bg: "#fbfbfa", panel: "#ffffff", line: "#e4e4e1", text: "#d2d2ce" };
  const dark = { bg: "#111113", panel: "#18181b", line: "#2a2a30", text: "#3a3a41" };
  const half = (c: typeof light, clip?: string) => (
    <div className="absolute inset-0 p-2" style={{ backgroundColor: c.bg, clipPath: clip }}>
      <div className="h-1.5 w-8 rounded-sm" style={{ backgroundColor: "#d9622b" }} />
      <div className="mt-2 rounded-sm border p-1.5" style={{ backgroundColor: c.panel, borderColor: c.line }}>
        <div className="h-1 w-12 rounded-sm" style={{ backgroundColor: c.text }} />
        <div className="mt-1 h-1 w-8 rounded-sm" style={{ backgroundColor: c.text }} />
      </div>
    </div>
  );
  return (
    <div className="relative h-20 overflow-hidden rounded-md border border-line">
      {id === "dark" ? half(dark) : half(light)}
      {id === "system" && half(dark, "polygon(100% 0, 100% 100%, 0 100%)")}
    </div>
  );
}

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
            className={`cursor-pointer rounded-lg border bg-panel p-3 ${current === o.id ? "border-accent ring-1 ring-accent" : "border-line hover:border-line-strong"}`}
          >
            <Preview id={o.id} />
            <span className="mt-3 flex items-center gap-2 text-sm font-medium">
              <input
                type="radio"
                name="theme"
                aria-label={o.label}
                aria-describedby={`theme-hint-${o.id}`}
                checked={current === o.id}
                onChange={() => pick(o.id)}
                className="accent-accent"
              />
              {o.label}
            </span>
            <span id={`theme-hint-${o.id}`} className="mt-1 block text-xs text-muted">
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
