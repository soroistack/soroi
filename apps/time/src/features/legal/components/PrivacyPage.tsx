import { appLogos } from "@soroi/suite";

export function PrivacyPage() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-2xl flex-col gap-8 px-4 py-16">
      <img src={appLogos.time} alt="" className="size-10 rounded-lg" />
      <div className="flex flex-col gap-2">
        <h1 className="font-display text-title font-medium tracking-tight">
          Privacy in Soroi Time
        </h1>
        <p className="text-fg-muted">
          This page covers the Soroi Time web app, its browser extension and its
          desktop app.
        </p>
      </div>
      <section className="flex flex-col gap-2">
        <h2 className="font-display text-lg font-medium tracking-tight">
          What Time stores
        </h2>
        <p className="text-fg-muted">
          Your time entries, clients, projects, questions and locks, and the
          time zone of your browser. They are stored in your Soroi workspace.
          The owners and admins of the workspace see the entries of every
          member. Your name and e-mail come from your Soroi account.
        </p>
      </section>
      <section className="flex flex-col gap-2">
        <h2 className="font-display text-lg font-medium tracking-tight">
          The browser extension
        </h2>
        <p className="text-fg-muted">
          The extension uses your Soroi sign-in in the same browser to read and
          start and stop your timer at time.soroi.dev. It keeps only your server
          choice in the browser. It reads no pages, tabs or browsing history,
          and it has no analytics.
        </p>
      </section>
      <section className="flex flex-col gap-2">
        <h2 className="font-display text-lg font-medium tracking-tight">
          The desktop app
        </h2>
        <p className="text-fg-muted">
          The desktop app keeps your entries on your computer. It sends them to
          Soroi Time only after you connect it to your Soroi account.
        </p>
      </section>
      <section className="flex flex-col gap-2">
        <h2 className="font-display text-lg font-medium tracking-tight">
          Sharing and deletion
        </h2>
        <p className="text-fg-muted">
          Soroi does not sell your data or share it with advertisers. You can
          delete your own entries in Time at any time. Owners and admins of a
          workspace can delete every entry in it.
        </p>
      </section>
    </main>
  );
}
