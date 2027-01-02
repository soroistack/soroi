import { Button, Modal } from "@soroi/ui";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTRPC } from "~/platform/trpc-client";

export function GoogleAccountsDialog({
  loginId,
  onClose,
}: {
  loginId: string;
  onClose: () => void;
}) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const { data, error, isPending } = useQuery(
    trpc.accounts.googleChoices.queryOptions({ loginId }, { retry: false }),
  );
  const connect = useMutation(
    trpc.accounts.connectGoogle.mutationOptions({
      onSuccess: () => queryClient.invalidateQueries(),
    }),
  );
  const cancel = useMutation(trpc.accounts.leaveGoogle.mutationOptions());
  const problem = error ?? connect.error;

  function close() {
    cancel.mutate({ loginId });
    onClose();
  }

  return (
    <Modal title="Connect Google Ads" onClose={close}>
      {isPending ? (
        <p className="text-fg-muted text-sm">
          Asking Google for your ad accounts…
        </p>
      ) : null}
      {data ? (
        <p className="text-fg-muted text-sm">
          {data.accounts.length === 0
            ? `${data.email} has no open Google Ads account.`
            : `Ad accounts of ${data.email}. Soroi Ads only reads them: budgets and campaigns stay as they are.`}
        </p>
      ) : null}
      {data && data.accounts.length > 0 ? (
        <ul className="flex flex-col gap-1">
          {data.accounts.map((account) => (
            <li
              key={account.externalId}
              className="flex items-center gap-3 py-2"
            >
              <div className="flex min-w-0 flex-1 flex-col">
                <span className="truncate font-medium">{account.name}</span>
                <span className="text-fg-subtle text-caption">
                  {account.externalId} · {account.currency}
                </span>
              </div>
              {account.connected ? (
                <span className="text-fg-muted text-sm">Connected</span>
              ) : (
                <Button
                  size="sm"
                  variant="primary"
                  disabled={connect.isPending}
                  onClick={() =>
                    connect.mutate({ loginId, externalId: account.externalId })
                  }
                >
                  Connect
                </Button>
              )}
            </li>
          ))}
        </ul>
      ) : null}
      {problem ? (
        <p role="alert" className="text-danger text-sm">
          {problem.message}
        </p>
      ) : null}
      <div className="flex justify-end">
        <Button variant="ghost" onClick={close}>
          Close
        </Button>
      </div>
    </Modal>
  );
}
