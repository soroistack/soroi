import { AccountPoint } from "~/features/landing/components/AccountPoint";
import { SessionPanel } from "~/features/landing/components/SessionPanel";

export function AccountSection() {
  return (
    <section
      id="account"
      className="grid scroll-mt-24 items-center gap-12 lg:grid-cols-2 lg:gap-16"
    >
      <div className="flex flex-col gap-8">
        <div className="flex flex-col gap-3">
          <h2 className="font-display text-title font-medium tracking-tight">
            One account, every app
          </h2>
          <p className="text-fg-muted">
            The apps share one login service. You do not sign up five times or
            invite your team five times.
          </p>
        </div>
        <ol className="flex flex-col gap-6">
          <AccountPoint number={1} title="Log in once">
            Log in with a password and 2FA. The session works in every app,
            because all apps run on subdomains of one domain.
          </AccountPoint>
          <AccountPoint number={2} title="Same workspaces everywhere">
            Make a workspace and invite people one time. Every app sees the same
            people and the same workspaces.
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
