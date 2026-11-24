import { buttonClasses } from "~/ui/button-classes";

// The "Continue with ..." logins. They are plain links, because the provider's page must load as a
// full page.
export function ProviderButtons({
  providers,
  next,
}: {
  providers: { id: string; name: string }[];
  next: string;
}) {
  if (providers.length === 0) return null;
  return (
    <div className="mb-5 space-y-2">
      {providers.map((p) => (
        <a
          key={p.id}
          href={`/login/oidc/${p.id}?next=${encodeURIComponent(next)}`}
          className={`${buttonClasses("secondary", "md")} w-full`}
        >
          Continue with {p.name}
        </a>
      ))}
      <div className="text-caption text-fg-subtle flex items-center gap-3 pt-3">
        <span className="bg-line h-px flex-1" />
        or with email
        <span className="bg-line h-px flex-1" />
      </div>
    </div>
  );
}
