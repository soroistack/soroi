export function PlayButton({ href }: { href: string }) {
  return (
    <>
      <a
        href={href}
        className="bg-accent text-accent-ink rounded-md px-6 py-3 text-lg font-semibold transition-[filter] duration-150 not-any-pointer-fine:hidden hover:brightness-110"
      >
        Play in the browser
      </a>
      <p className="any-pointer-fine:hidden">
        Open this page on a computer to play it in the browser.
      </p>
    </>
  );
}
