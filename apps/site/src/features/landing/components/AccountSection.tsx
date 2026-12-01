import { AccountPoint } from "~/features/landing/components/AccountPoint";
import { SessionPanel } from "~/features/landing/components/SessionPanel";

export function AccountSection() {
  return (
    <section
      id="together"
      className="grid scroll-mt-24 items-center gap-12 lg:grid-cols-2 lg:gap-16"
    >
      <div className="flex flex-col gap-8">
        <div className="flex flex-col gap-3">
          <h2 className="font-display text-title font-medium tracking-tight">
            Tools that belong together
          </h2>
          <p className="text-fg-muted">
            Every app is small and does one job. Together they share the things
            you would otherwise set up again and again.
          </p>
        </div>
        <ol className="flex flex-col gap-6">
          <AccountPoint number={1} title="Same people, same workspaces">
            Make a workspace and invite people one time. Every app knows them.
          </AccountPoint>
          <AccountPoint number={2} title="Sign in once">
            With Google or a password, and two-factor. It works in every app,
            because they all run on subdomains of one domain.
          </AccountPoint>
          <AccountPoint number={3} title="⌘K to switch">
            Press ⌘K in any app to jump to another one. It works on this page
            too.
          </AccountPoint>
        </ol>
      </div>
      <SessionPanel />
    </section>
  );
}
