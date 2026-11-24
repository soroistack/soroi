import type { Theme } from "~/features/accounts/accounts";
import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";
import { ThemePreview } from "~/features/settings/components/ThemePreview";
import { applyTheme } from "~/features/settings/theme";
import { useTRPC } from "~/platform/trpc-client";
import { FormError } from "~/ui/FormError";
import { SectionHeader } from "~/ui/SectionHeader";

const options: { id: Theme; label: string; hint: string }[] = [
  {
    id: "system",
    label: "Same as system",
    hint: "Follows the light or dark setting of your device.",
  },
  { id: "light", label: "Light", hint: "Always light." },
  { id: "dark", label: "Dark", hint: "Always dark." },
];

export function AppearanceSection({ theme }: { theme: Theme }) {
  const trpc = useTRPC();
  const router = useRouter();
  const [current, setCurrent] = useState(theme);
  // The root route puts the account's theme on <html>, so it loads again after the save.
  const save = useMutation(
    trpc.accounts.setTheme.mutationOptions({
      onSuccess: () => router.invalidate(),
    }),
  );
  function pick(t: Theme) {
    setCurrent(t);
    applyTheme(t);
    save.mutate({ theme: t });
  }
  return (
    <section>
      <SectionHeader
        title="Appearance"
        description="Saved to your account, so it follows you to every device."
      />
      <div className="grid gap-3 sm:grid-cols-3">
        {options.map((o) => (
          <label
            key={o.id}
            className={`rounded-panel bg-surface shadow-highlight has-focus-visible:outline-accent cursor-pointer border p-3 transition-colors has-focus-visible:outline-2 has-focus-visible:outline-offset-2 ${current === o.id ? "border-accent/70 ring-accent/50 ring-1" : "border-line hover:border-line-strong"}`}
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
                className="accent-accent size-4 cursor-pointer focus-visible:outline-none"
              />
              {o.label}
            </span>
            <span
              id={`theme-hint-${o.id}`}
              className="text-fg-muted mt-1 block px-1 text-xs"
            >
              {o.hint}
            </span>
          </label>
        ))}
      </div>
      <div className="mt-3">
        <FormError message={save.error?.message ?? ""} />
      </div>
    </section>
  );
}
