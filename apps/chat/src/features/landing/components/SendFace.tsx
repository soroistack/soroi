import { SendHorizontal } from "lucide-react";

export function SendFace({ ready }: { ready: boolean }) {
  return (
    <span
      data-ready={ready || undefined}
      className="rounded-control bg-accent text-accent-ink grid size-9 shrink-0 place-items-center opacity-30 transition-opacity data-ready:opacity-100"
    >
      <SendHorizontal className="size-4" />
    </span>
  );
}
