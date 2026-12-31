import { ShieldCheck } from "lucide-react";

export function SecurityNote() {
  return (
    <aside className="flex max-w-2xl gap-4">
      <ShieldCheck className="text-fg-subtle mt-0.5 size-5 shrink-0" />
      <div className="flex flex-col gap-1">
        <h2 className="font-medium">Ready for quantum computers</h2>
        <p className="text-fg-muted text-sm leading-6">
          Connections to every Soroi app use post-quantum encryption in current
          browsers. It protects traffic recorded today from the quantum
          computers of the future.
        </p>
        <p className="text-fg-subtle font-mono text-xs leading-5">
          TLS 1.3, X25519MLKEM768
        </p>
      </div>
    </aside>
  );
}
