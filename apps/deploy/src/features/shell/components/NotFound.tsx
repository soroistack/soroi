import { Link } from "@tanstack/react-router";

export function NotFound() {
  return (
    <main className="mx-auto flex max-w-xl flex-col gap-4 px-4 py-24">
      <h1 className="text-3xl font-semibold">Lost in space</h1>
      <p className="text-white/70">This page does not exist.</p>
      <Link to="/" className="text-cyan-300">
        Back to mission control
      </Link>
    </main>
  );
}
