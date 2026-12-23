import { cn } from "@soroi/ui";
import { LocateFixed } from "lucide-react";

export function MapButtons({ onLocate }: { onLocate: () => void }) {
  const button =
    "border-line bg-surface/95 flex size-10 cursor-pointer items-center justify-center rounded-xl border shadow-md backdrop-blur-xl active:scale-97";
  return (
    <div className="absolute top-3 right-3 z-10 flex flex-col gap-2">
      <button
        type="button"
        title="Your location"
        onClick={onLocate}
        className={cn(button, "text-fg-muted")}
      >
        <LocateFixed className="size-5" />
      </button>
    </div>
  );
}
