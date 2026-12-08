import type { MethodData } from "~/features/payments/payments-data";
import { Button, ConfirmButton } from "@soroi/ui";
import { useMutation } from "@tanstack/react-query";
import { Landmark, Link2, Pencil, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { usePaymentsRefresh } from "~/features/payments/components/use-payments-refresh";
import { KIND_LABEL, methodShort } from "~/features/payments/pay-details";
import { useTRPC } from "~/platform/trpc-client";

export function MethodRow({
  method,
  onEdit,
}: {
  method: MethodData;
  onEdit: () => void;
}) {
  const trpc = useTRPC();
  const refresh = usePaymentsRefresh();
  const options = {
    onSuccess: () => refresh(),
    onError: (error: { message: string }) => toast.error(error.message),
  };
  const setDefault = useMutation(
    trpc.payments.setDefault.mutationOptions(options),
  );
  const remove = useMutation(trpc.payments.remove.mutationOptions(options));
  const Icon = method.kind === "iban" ? Landmark : Link2;

  return (
    <li className="flex flex-wrap items-center gap-3 px-3 py-3">
      <span className="bg-raised text-fg-muted grid size-9 shrink-0 place-items-center rounded-full">
        <Icon className="size-4" />
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="flex items-center gap-2 font-medium">
          {KIND_LABEL[method.kind]}
          {method.isDefault ? (
            <span className="text-accent text-caption font-normal">
              Default
            </span>
          ) : null}
        </span>
        <span className="text-fg-subtle text-caption truncate">
          <span className="font-mono">
            {methodShort(method.kind, method.value)}
          </span>
          {method.holder ? ` · ${method.holder}` : ""}
        </span>
      </span>
      <span className="flex items-center gap-1">
        {method.isDefault ? null : (
          <Button
            variant="ghost"
            size="sm"
            loading={setDefault.isPending}
            onClick={() => setDefault.mutate({ id: method.id })}
          >
            Make default
          </Button>
        )}
        <Button
          variant="ghost"
          size="icon"
          aria-label={`Edit ${KIND_LABEL[method.kind]}`}
          title="Edit"
          onClick={onEdit}
        >
          <Pencil />
        </Button>
        <ConfirmButton
          variant="ghost"
          size="icon"
          aria-label={`Remove ${KIND_LABEL[method.kind]}`}
          confirmLabel={<Trash2 />}
          loading={remove.isPending}
          onConfirm={() => remove.mutate({ id: method.id })}
        >
          <Trash2 />
        </ConfirmButton>
      </span>
    </li>
  );
}
