import { useSuspenseQuery } from "@tanstack/react-query";
import { useTRPC } from "~/platform/trpc-client";

// Checkboxes for the affected monitors. None picked means the whole service.
export function MonitorPicker({
  value,
  onChange,
}: {
  value: string[];
  onChange: (ids: string[]) => void;
}) {
  const trpc = useTRPC();
  const { data: monitors } = useSuspenseQuery(
    trpc.monitors.list.queryOptions(),
  );
  return (
    <fieldset className="flex flex-col gap-1.5">
      <legend className="mb-1.5 text-sm font-medium">Affected monitors</legend>
      {monitors.length === 0 ? (
        <p className="text-fg-muted text-caption">
          No monitors yet. The incident covers the whole service.
        </p>
      ) : (
        <div className="rounded-control bg-raised/50 flex max-h-48 flex-col overflow-y-auto py-1">
          {monitors.map((item) => (
            <label
              key={item.id}
              className="hover:bg-raised flex cursor-pointer items-center gap-3 px-3 py-1.5 text-sm"
            >
              <input
                type="checkbox"
                className="accent-accent size-4"
                checked={value.includes(item.id)}
                onChange={(event) =>
                  onChange(
                    event.target.checked
                      ? [...value, item.id]
                      : value.filter((id) => id !== item.id),
                  )
                }
              />
              {item.name}
            </label>
          ))}
        </div>
      )}
      <p className="text-fg-subtle text-caption">
        None picked: it shows on every status page.
      </p>
    </fieldset>
  );
}
