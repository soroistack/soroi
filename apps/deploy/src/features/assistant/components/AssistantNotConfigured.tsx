import { PlugZap } from "lucide-react";

export function AssistantNotConfigured() {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-3 px-6 py-12 text-center">
      <span className="border-line-strong bg-raised/60 text-fg-subtle grid size-12 place-items-center rounded-full border">
        <PlugZap aria-hidden className="size-5" />
      </span>
      <h3 className="font-display text-fg text-lg tracking-tight">
        Assistant not configured
      </h3>
      <p className="text-fg-muted max-w-xs text-sm">
        This Orbit has no Claude API key yet. An operator sets{" "}
        <code className="text-fg font-mono text-xs">ANTHROPIC_API_KEY</code> to
        turn on the assistant.
      </p>
    </div>
  );
}
