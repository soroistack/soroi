import { Button } from "~/ui/Button";

export function ConflictBanner({
  by,
  onLoadTheirs,
  onKeepMine,
}: {
  by: string | null;
  onLoadTheirs: () => void;
  onKeepMine: () => void;
}) {
  return (
    <div
      role="alert"
      className="bg-warn/15 text-fg flex flex-wrap items-center gap-3 px-4 py-2 text-sm"
    >
      <p className="min-w-0 flex-1">
        {by ? `${by} changed this option` : "Someone changed this option"} while
        you were tweaking it. Which version stays?
      </p>
      <Button size="sm" variant="ghost" onClick={onLoadTheirs}>
        Load the new one
      </Button>
      <Button size="sm" onClick={onKeepMine}>
        Keep mine
      </Button>
    </div>
  );
}
