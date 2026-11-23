import { buttonClasses } from "../ui/buttonClasses";

type Provider = { id: string; name: string };

// ProviderButtons are the "Continue with ..." logins. They are plain links, because the provider's page
// must load as a full page.
export function ProviderButtons({ providers, next }: { providers: Provider[]; next: string }) {
  if (providers.length === 0) return null;
  return (
    <div className="space-y-2">
      {providers.map((p) => (
        <a key={p.id} href={`/login/oidc/${p.id}?next=${encodeURIComponent(next)}`} className={`${buttonClasses("secondary", "md")} w-full`}>
          Continue with {p.name}
        </a>
      ))}
      <div className="flex items-center gap-3 pt-3 text-caption text-fg-subtle">
        <span className="h-px flex-1 bg-line" />
        or with email
        <span className="h-px flex-1 bg-line" />
      </div>
    </div>
  );
}
