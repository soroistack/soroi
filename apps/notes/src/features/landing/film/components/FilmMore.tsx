import { desktopAppUrl } from "@soroi/suite";

export function FilmMore() {
  return (
    <section className="flex flex-col items-start gap-10 px-4 sm:px-8">
      <p className="film-more text-fg-muted font-display font-medium">
        Pages <b>save while you type</b>. Each one lists{" "}
        <b>the pages that link to it</b>. Paste <b>an image</b> and it stays in
        the text. Give a page <b>a date</b> and it shows in Soroi Calendar. Add{" "}
        <b>someone by e-mail</b> and they edit just that page. Claude Code reads
        and writes pages <b>over MCP</b>. The desktop app for Linux and macOS
        keeps everything <b>on your own computer</b>, with no account.
      </p>
      <a
        href={desktopAppUrl("notes")}
        className="rounded-control bg-raised hover:bg-accent hover:text-accent-ink inline-flex h-14 items-center px-8 text-lg font-semibold transition-colors duration-150"
      >
        Get the desktop app
      </a>
    </section>
  );
}
