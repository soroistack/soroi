import type { Locale } from "~/features/i18n/locales";
import { useMutation } from "@tanstack/react-query";
import { Languages } from "lucide-react";
import { localeCookie } from "~/features/i18n/locale-cookie";
import { asLocale, LOCALES } from "~/features/i18n/locales";
import { useLocale, useT } from "~/features/i18n/use-t";
import { useTRPC } from "~/platform/trpc-client";

// Sets the shared cookie and reloads, so the server renders every text, date and error in the
// new language. Signed-in people also save it for e-mails.
export function LanguageSwitcher({ signedIn = true }: { signedIn?: boolean }) {
  const t = useT();
  const locale = useLocale();
  const trpc = useTRPC();
  const save = useMutation(trpc.i18n.setLocale.mutationOptions());

  async function pick(next: Locale) {
    document.cookie = localeCookie(next);
    if (signedIn) await save.mutateAsync({ locale: next }).catch(() => null);
    window.location.reload();
  }

  return (
    <label className="rounded-control bg-raised/40 text-fg-subtle hover:bg-raised/70 hover:text-fg-muted focus-within:bg-raised/70 relative flex h-9 items-center gap-1.5 px-2.5 text-xs transition-colors">
      <Languages className="size-4 shrink-0" aria-hidden />
      <span className="font-mono uppercase">{locale}</span>
      <select
        aria-label={t("language.label")}
        value={locale}
        onChange={(event) => {
          const next = asLocale(event.target.value);
          if (next && next !== locale) void pick(next);
        }}
        className="absolute inset-0 cursor-pointer opacity-0"
      >
        {LOCALES.map((option) => (
          <option
            key={option.code}
            value={option.code}
            lang={option.code}
            className="bg-surface-solid text-fg"
          >
            {option.name}
          </option>
        ))}
      </select>
    </label>
  );
}
