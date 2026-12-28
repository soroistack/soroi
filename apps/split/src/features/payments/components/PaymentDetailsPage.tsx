import type { MethodData } from "~/features/payments/payments-data";
import { useState } from "react";
import { Button, cn, PageHeader } from "@soroi/ui";
import { useSuspenseQuery } from "@tanstack/react-query";
import { Link, useHydrated, useRouteContext } from "@tanstack/react-router";
import { Plus } from "lucide-react";
import { MethodDialog } from "~/features/payments/components/MethodDialog";
import { MethodRow } from "~/features/payments/components/MethodRow";
import { useTRPC } from "~/platform/trpc-client";

const when = (date: Date) =>
  date.toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });

export function PaymentDetailsPage() {
  const trpc = useTRPC();
  const { session } = useRouteContext({ from: "/_app" });
  const { data } = useSuspenseQuery(trpc.payments.mine.queryOptions());
  // The server does not know the visitor's time zone, so times show after hydration.
  const hydrated = useHydrated();
  const [editing, setEditing] = useState<MethodData | "new" | null>(null);

  return (
    <div className="flex-1 overflow-y-auto">
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-8 px-4 py-10 sm:px-6">
        <PageHeader
          title="Payment details"
          description="How people in your groups pay you back. Only people who share a group with you see them."
          actions={
            <Button variant="primary" onClick={() => setEditing("new")}>
              <Plus />
              Add method
            </Button>
          }
        />

        {data.requests.length ? (
          <section className="bg-accent/10 rounded-panel flex flex-col gap-2 p-4">
            <h2 className="text-sm font-medium">They want to pay you back</h2>
            <ul className="text-fg-muted flex flex-col gap-1 text-sm">
              {data.requests.map((item) => (
                <li key={`${item.groupId}-${item.fromName}`}>
                  {item.fromName} asked for your details in{" "}
                  <Link
                    to="/g/$groupId"
                    params={{ groupId: item.groupId }}
                    className="text-accent hover:underline"
                  >
                    {item.groupName}
                  </Link>
                  .
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        <section className="flex flex-col gap-2">
          <h2 className="text-fg-muted text-sm font-medium">Your methods</h2>
          {data.methods.length ? (
            <ul className="bg-surface rounded-panel flex flex-col">
              {data.methods.map((method) => (
                <MethodRow
                  key={method.id}
                  method={method}
                  onEdit={() => setEditing(method)}
                />
              ))}
            </ul>
          ) : (
            <div className="bg-surface rounded-panel flex flex-col items-center gap-3 px-6 py-10 text-center">
              <p className="text-fg-muted max-w-sm">
                Add your IBAN, or a Revolut, PayPal or Wise link. People who owe
                you see it when they settle up.
              </p>
              <Button onClick={() => setEditing("new")}>
                <Plus />
                Add method
              </Button>
            </div>
          )}
          <p className="text-fg-subtle text-caption">
            Groups show the default first. To show one method in a group, pick
            it in the group's settings. Lists show an IBAN masked; the full one
            shows only to someone who pays you.
          </p>
        </section>

        <section className="flex flex-col gap-2">
          <h2 className="text-fg-muted text-sm font-medium">Recent changes</h2>
          {data.log.length ? (
            <ul className="bg-surface rounded-panel flex flex-col px-4 py-2">
              {data.log.map((item) => (
                <li
                  key={item.id}
                  className="flex items-baseline justify-between gap-4 py-1.5 text-sm"
                >
                  <span className="text-fg-muted min-w-0 first-letter:uppercase">
                    {item.text}
                    {item.via ? (
                      <span className="text-fg-subtle"> via {item.via}</span>
                    ) : null}
                  </span>
                  <span
                    className={cn(
                      "text-fg-subtle text-caption shrink-0 tabular-nums",
                      !hydrated && "invisible",
                    )}
                  >
                    {hydrated ? when(item.createdAt) : "10 Jan, 00:00"}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-fg-subtle text-sm">No changes yet.</p>
          )}
          <p className="text-fg-subtle text-caption">
            Split e-mails you after every change, so nobody can switch your
            details without you knowing.
          </p>
        </section>
      </div>

      {editing ? (
        <MethodDialog
          method={editing === "new" ? undefined : editing}
          holderName={session.user.name ?? ""}
          canBeDefault={data.methods.length > (editing === "new" ? 0 : 1)}
          onClose={() => setEditing(null)}
        />
      ) : null}
    </div>
  );
}
