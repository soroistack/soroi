import { ConnectButtons } from "~/features/accounts/components/ConnectButtons";

export function NoAccounts() {
  return (
    <section className="rounded-panel bg-surface flex flex-col items-start gap-4 p-8">
      <div className="flex flex-col gap-1.5">
        <h1 className="font-display text-title font-medium tracking-tight">
          All your ads on one page
        </h1>
        <p className="text-fg-muted max-w-xl">
          Connect Google Ads and Meta. You see what every campaign costs and
          brings, keep the month in budget, and approve what your agent
          proposes.
        </p>
      </div>
      <ConnectButtons />
    </section>
  );
}
