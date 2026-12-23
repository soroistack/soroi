import type { MethodKind } from "~/features/payments/pay-details";
import type { MethodData } from "~/features/payments/payments-data";
import { useState } from "react";
import { Button, cn, Modal, TextField } from "@soroi/ui";
import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";
import { usePaymentsRefresh } from "~/features/payments/components/use-payments-refresh";
import {
  checkMethod,
  formatIban,
  handleExample,
  KIND_LABEL,
  METHOD_KINDS,
} from "~/features/payments/pay-details";
import { useTRPC } from "~/platform/trpc-client";

// Adds or edits one way to get paid. The IBAN check runs here and again on the server.
export function MethodDialog({
  method,
  holderName,
  canBeDefault,
  onClose,
}: {
  method?: MethodData;
  holderName: string;
  canBeDefault: boolean;
  onClose: () => void;
}) {
  const trpc = useTRPC();
  const refresh = usePaymentsRefresh();
  const [kind, setKind] = useState<MethodKind>(method?.kind ?? "iban");
  const [value, setValue] = useState(
    method
      ? method.kind === "iban"
        ? formatIban(method.value)
        : method.value
      : "",
  );
  const [holder, setHolder] = useState(method?.holder || holderName);
  const [makeDefault, setMakeDefault] = useState(false);
  const [tried, setTried] = useState(false);
  const checked = checkMethod(kind, value, holder);
  const problem = tried && !checked.ok ? checked.error : null;

  const save = useMutation(
    trpc.payments.save.mutationOptions({
      onSuccess: async () => {
        await refresh();
        toast.success(
          method ? "Payment method saved." : "Payment method added.",
        );
        onClose();
      },
      onError: (error) => toast.error(error.message),
    }),
  );

  return (
    <Modal
      title={method ? "Edit payment method" : "Add payment method"}
      onClose={onClose}
    >
      <form
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          setTried(true);
          if (!checked.ok) return;
          save.mutate({
            id: method?.id,
            kind,
            value,
            holder: kind === "iban" ? holder : undefined,
            isDefault: makeDefault || undefined,
          });
        }}
      >
        <div
          role="radiogroup"
          aria-label="Kind"
          className="bg-raised/60 rounded-control grid grid-cols-4 gap-1 p-1"
        >
          {METHOD_KINDS.map((item) => (
            <button
              key={item}
              type="button"
              role="radio"
              aria-checked={kind === item}
              onClick={() => {
                setKind(item);
                setTried(false);
              }}
              className={cn(
                "rounded-chip cursor-pointer px-2 py-1.5 text-sm transition-colors",
                kind === item
                  ? "bg-surface text-fg font-medium"
                  : "text-fg-muted hover:text-fg",
              )}
            >
              {KIND_LABEL[item]}
            </button>
          ))}
        </div>

        {kind === "iban" ? (
          <>
            <TextField
              label="IBAN"
              autoFocus
              value={value}
              onChange={(event) => setValue(event.target.value)}
              onBlur={() => value && setTried(true)}
              placeholder="EE38 2200 2210 2014 5685"
              autoComplete="off"
              spellCheck={false}
              className="[&_input]:font-mono"
            />
            <TextField
              label="Account holder"
              value={holder}
              onChange={(event) => setHolder(event.target.value)}
              maxLength={70}
            />
          </>
        ) : (
          <TextField
            label={`Your ${KIND_LABEL[kind]} link`}
            autoFocus
            value={value}
            onChange={(event) => setValue(event.target.value)}
            onBlur={() => value && setTried(true)}
            placeholder={handleExample(kind)}
            autoComplete="off"
            spellCheck={false}
          />
        )}

        {problem ? (
          <p role="alert" className="text-del text-sm">
            {problem}
          </p>
        ) : null}

        {canBeDefault && !method?.isDefault ? (
          <label className="text-fg-muted flex cursor-pointer items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={makeDefault}
              onChange={(event) => setMakeDefault(event.target.checked)}
              className="accent-accent size-4"
            />
            Show this first in my groups
          </label>
        ) : null}

        <p className="text-fg-subtle text-caption">
          Only people who share a group with you see this. Split e-mails you
          after every change.
        </p>

        <div className="flex justify-end gap-2">
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" loading={save.isPending}>
            {method ? "Save" : "Add"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
