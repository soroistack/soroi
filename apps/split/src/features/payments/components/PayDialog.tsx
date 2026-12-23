import type { GroupData, TransferData } from "~/features/entries/group-data";
import { Button, Modal } from "@soroi/ui";
import { useMutation, useQuery } from "@tanstack/react-query";
import { ExternalLink } from "lucide-react";
import { toast } from "sonner";
import { useSaveEntry } from "~/features/entries/components/use-save-entry";
import { localToday } from "~/features/entries/days";
import { useRefresh } from "~/features/groups/components/use-refresh";
import { amountText, formatMoney } from "~/features/money/amount";
import { CopyRow } from "~/features/payments/components/CopyRow";
import { EpcQr } from "~/features/payments/components/EpcQr";
import {
  epcPayload,
  formatIban,
  KIND_LABEL,
  linkFillsAmount,
  methodLink,
  methodShort,
  paymentReference,
} from "~/features/payments/pay-details";
import { useTRPC } from "~/platform/trpc-client";

// The settle-up screen of the one who owes: the receiver's details, the amount and a reference to copy.
// "Mark as paid" records the payment; the receiver confirms it later.
export function PayDialog({
  group,
  transfer,
  onClose,
}: {
  group: GroupData;
  transfer: TransferData;
  onClose: () => void;
}) {
  const trpc = useTRPC();
  const refresh = useRefresh(group.id);
  const cur = group.currency;
  const receiver = group.people.find((item) => item.id === transfer.to);
  const payer = group.people.find((item) => item.id === transfer.from);
  const name = receiver?.name ?? "them";
  const details = useQuery(
    trpc.payments.details.queryOptions({
      groupId: group.id,
      personId: transfer.to,
    }),
  );
  const reference = paymentReference(group.name);
  const amount = { minor: transfer.amount, currency: cur };

  const request = useMutation(
    trpc.payments.request.mutationOptions({
      onSuccess: async (result) => {
        toast.success(
          result.sent
            ? `Split asked ${name} to add payment details.`
            : `${name} was asked today already.`,
        );
        await refresh();
      },
      onError: (error) => toast.error(error.message),
    }),
  );
  const { save, newId } = useSaveEntry(group.id, undefined, () => {
    onClose();
    toast.success(`Payment recorded. ${name} can confirm they got it.`);
  });

  const methods = details.data?.methods ?? [];

  return (
    <Modal title={`Pay ${name}`} onClose={onClose}>
      <div className="flex flex-col gap-2">
        <CopyRow
          label="Amount"
          value={amountText(transfer.amount, cur)}
          display={formatMoney(transfer.amount, cur)}
          mono
        />
        <CopyRow label="Reference" value={reference} />
      </div>

      {details.isPending ? (
        <p className="text-fg-subtle text-sm">Loading {name}'s details…</p>
      ) : details.error ? (
        <p className="text-del text-sm">{details.error.message}</p>
      ) : methods.length === 0 ? (
        <div className="bg-raised/60 rounded-control flex flex-col items-start gap-3 p-4">
          <p className="text-fg-muted text-sm">
            {details.data.status === "guest"
              ? `${name} is a guest without a Soroi account, so they cannot add payment details. Ask them how they want to be paid.`
              : details.data.status === "invited"
                ? `${name} has not joined Split yet. Once they join, they can add payment details.`
                : `${name} has no payment details yet.`}
          </p>
          {details.data.status === "none" ? (
            <Button
              size="sm"
              disabled={receiver?.requested}
              loading={request.isPending}
              onClick={() =>
                request.mutate({ groupId: group.id, personId: transfer.to })
              }
            >
              {receiver?.requested ? "Details requested" : "Request details"}
            </Button>
          ) : null}
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          {methods.map((method) => {
            const link = methodLink(method.kind, method.value, amount);
            const epc =
              method.kind === "iban"
                ? epcPayload({
                    name: method.holder,
                    iban: method.value,
                    minor: transfer.amount,
                    currency: cur,
                    reference,
                  })
                : null;
            return (
              <section key={method.id} className="flex flex-col gap-2">
                <h3 className="text-fg-muted text-sm font-medium">
                  {KIND_LABEL[method.kind]}
                </h3>
                {method.kind === "iban" ? (
                  <>
                    <CopyRow label="Account holder" value={method.holder} />
                    <CopyRow
                      label="IBAN"
                      value={method.value}
                      display={formatIban(method.value)}
                      mono
                    />
                    {epc ? (
                      <div className="flex items-center gap-4 pt-1">
                        <EpcQr text={epc} />
                        <p className="text-fg-subtle text-caption">
                          Scan with your banking app. It fills in the name,
                          IBAN, amount and reference.
                        </p>
                      </div>
                    ) : null}
                  </>
                ) : (
                  <>
                    <CopyRow
                      label="Link"
                      value={link ?? ""}
                      display={methodShort(method.kind, method.value)}
                    />
                    <div className="flex flex-wrap items-center gap-3">
                      <a
                        href={link ?? undefined}
                        target="_blank"
                        rel="noreferrer"
                        className="text-accent flex items-center gap-1.5 text-sm font-medium hover:underline"
                      >
                        Open {KIND_LABEL[method.kind]}
                        <ExternalLink className="size-3.5" />
                      </a>
                      <span className="text-fg-subtle text-caption">
                        {linkFillsAmount(method.kind)
                          ? "The amount is filled in."
                          : `Type ${formatMoney(transfer.amount, cur)} there.`}
                      </span>
                    </div>
                  </>
                )}
              </section>
            );
          })}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-end gap-2">
        <span className="text-fg-subtle text-caption mr-auto">
          Paid? Record it so the balances change.
        </span>
        <Button onClick={onClose}>Close</Button>
        <Button
          variant="primary"
          loading={save.isPending}
          onClick={() =>
            save.mutate({
              id: newId,
              groupId: group.id,
              kind: "payment",
              title: `${payer?.name ?? "Someone"} paid ${name}`,
              amount: transfer.amount,
              day: localToday(),
              payers: [{ personId: transfer.from, paid: transfer.amount }],
              split: {
                mode: "exact",
                parts: [{ personId: transfer.to, value: transfer.amount }],
              },
            })
          }
        >
          Mark as paid
        </Button>
      </div>
    </Modal>
  );
}
