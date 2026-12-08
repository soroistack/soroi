import { useState } from "react";
import { Button, cn, inputClasses } from "@soroi/ui";
import {
  useMutation,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query";
import { ArrowDown, ArrowUp, X } from "lucide-react";
import { toast } from "sonner";
import { useTRPC } from "~/platform/trpc-client";

type Item = { monitorId: string; label: string | null; name: string };

// The page's monitors in order, each with an optional public name. Saved as one list.
export function PageMonitors({
  pageId,
  items,
}: {
  pageId: string;
  items: Item[];
}) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const { data: monitors } = useSuspenseQuery(
    trpc.monitors.list.queryOptions(),
  );
  const [list, setList] = useState(items);
  const dirty = JSON.stringify(list) !== JSON.stringify(items);
  const save = useMutation(
    trpc.pages.setMonitors.mutationOptions({
      onError: (error) => toast.error(error.message),
      onSuccess: async () => {
        await queryClient.invalidateQueries({ queryKey: trpc.pages.pathKey() });
        toast.success("Saved. The public page shows the new list.");
      },
    }),
  );
  const unused = monitors.filter(
    (item) => !list.some((row) => row.monitorId === item.id),
  );

  function move(index: number, by: number) {
    setList((old) => {
      const next = [...old];
      const [row] = next.splice(index, 1);
      next.splice(index + by, 0, row!);
      return next;
    });
  }

  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h2 className="font-display text-lg font-medium tracking-tight">
          Monitors on this page
        </h2>
        <span className="text-fg-subtle text-caption">
          The public name is optional. URLs never show.
        </span>
      </div>
      <div className="rounded-panel bg-surface/70 flex flex-col gap-1 p-3">
        {list.length === 0 ? (
          <p className="text-fg-muted px-2 py-3">
            No monitors yet. Add them below.
          </p>
        ) : (
          list.map((row, index) => (
            <div
              key={row.monitorId}
              className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] items-center gap-3 px-2 py-1.5"
            >
              <span className="truncate text-sm">{row.name}</span>
              <input
                className={`${inputClasses} h-9`}
                value={row.label ?? ""}
                placeholder={row.name}
                maxLength={80}
                aria-label={`Public name of ${row.name}`}
                onChange={(event) =>
                  setList((old) =>
                    old.map((item) =>
                      item.monitorId === row.monitorId
                        ? { ...item, label: event.target.value || null }
                        : item,
                    ),
                  )
                }
              />
              <span className="flex">
                <Button
                  size="icon"
                  variant="ghost"
                  aria-label="Move up"
                  disabled={index === 0}
                  onClick={() => move(index, -1)}
                >
                  <ArrowUp />
                </Button>
                <Button
                  size="icon"
                  variant="ghost"
                  aria-label="Move down"
                  disabled={index === list.length - 1}
                  onClick={() => move(index, 1)}
                >
                  <ArrowDown />
                </Button>
                <Button
                  size="icon"
                  variant="ghost"
                  aria-label={`Remove ${row.name}`}
                  onClick={() =>
                    setList((old) =>
                      old.filter((item) => item.monitorId !== row.monitorId),
                    )
                  }
                >
                  <X />
                </Button>
              </span>
            </div>
          ))
        )}
        <div className="flex flex-wrap items-center justify-between gap-3 px-2 pt-2">
          <select
            className={cn(inputClasses, "h-9 w-auto max-w-full")}
            value=""
            disabled={unused.length === 0}
            onChange={(event) => {
              const found = monitors.find(
                (item) => item.id === event.target.value,
              );
              if (found)
                setList((old) => [
                  ...old,
                  { monitorId: found.id, label: null, name: found.name },
                ]);
            }}
            aria-label="Add a monitor"
          >
            <option value="">
              {unused.length === 0
                ? "Every monitor is on the page"
                : "Add a monitor"}
            </option>
            {unused.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </select>
          <span className="flex gap-2">
            {dirty ? (
              <Button size="sm" variant="ghost" onClick={() => setList(items)}>
                Undo
              </Button>
            ) : null}
            <Button
              size="sm"
              variant="primary"
              disabled={!dirty}
              loading={save.isPending}
              onClick={() =>
                save.mutate({
                  id: pageId,
                  items: list.map((row) => ({
                    monitorId: row.monitorId,
                    label: row.label,
                  })),
                })
              }
            >
              Save list
            </Button>
          </span>
        </div>
      </div>
    </section>
  );
}
