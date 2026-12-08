import { Link } from "@tanstack/react-router";
import { Landmark } from "lucide-react";

// Shown to someone who is owed money, or was asked for details, and has no way to get paid yet.
export function DetailsNudge({ text }: { text: string }) {
  return (
    <div className="bg-accent/10 rounded-panel flex flex-col items-start gap-3 p-4">
      <p className="text-fg flex gap-3 text-sm">
        <Landmark className="text-accent size-5 shrink-0" />
        {text}
      </p>
      <Link
        to="/details"
        className="bg-accent text-accent-ink rounded-control ml-8 px-3 py-1.5 text-sm font-medium"
      >
        Add payment details
      </Link>
    </div>
  );
}
