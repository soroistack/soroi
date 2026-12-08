import { cn, inputClasses } from "@soroi/ui";
import { useMutation, useSuspenseQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { toast } from "sonner";
import { usePaymentsRefresh } from "~/features/payments/components/use-payments-refresh";
import { KIND_LABEL, methodShort } from "~/features/payments/pay-details";
import { useTRPC } from "~/platform/trpc-client";

// Which of the viewer's payment methods this group sees.
export function GroupMethodField({ groupId }: { groupId: string }) {
  const trpc = useTRPC();
  const refresh = usePaymentsRefresh();
  const { data } = useSuspenseQuery(trpc.payments.mine.queryOptions());
  const chosen =
    data.groupChoices.find((item) => item.groupId === groupId)?.methodId ?? "";
  const pick = useMutation(
    trpc.payments.setGroupMethod.mutationOptions({
      onSuccess: () => refresh(),
      onError: (error) => toast.error(error.message),
    }),
  );

  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-sm font-medium">Your payment details here</span>
      {data.methods.length ? (
        <select
          value={chosen}
          disabled={pick.isPending}
          onChange={(event) =>
            pick.mutate({ groupId, methodId: event.target.value || null })
          }
          className={cn(inputClasses, "h-10")}
        >
          <option value="">All my methods, the default first</option>
          {data.methods.map((method) => (
            <option key={method.id} value={method.id}>
              Only {KIND_LABEL[method.kind]}{" "}
              {methodShort(method.kind, method.value)}
            </option>
          ))}
        </select>
      ) : (
        <p className="text-fg-muted text-sm">
          You have no payment details yet.{" "}
          <Link to="/details" className="text-accent hover:underline">
            Add them
          </Link>{" "}
          so people here can pay you back.
        </p>
      )}
    </div>
  );
}
