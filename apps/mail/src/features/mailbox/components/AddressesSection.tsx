import { useRef, useState } from "react";
import { Button, cn, ConfirmButton } from "@soroi/ui";
import {
  useMutation,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import { SettingsSection } from "~/features/mailbox/components/SettingsSection";
import { useBox } from "~/features/mailbox/components/use-box";
import { fieldLook, softButton } from "~/features/shell/look";
import { KeyHint } from "~/features/shortcuts/components/KeyHint";
import { useKeys } from "~/features/shortcuts/use-keys";
import { useTRPC } from "~/platform/trpc-client";

export function AddressesSection() {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const box = useBox();
  const field = useRef<HTMLInputElement>(null);
  const [address, setAddress] = useState("");
  const { data: boxes } = useSuspenseQuery(trpc.mailbox.list.queryOptions());
  const open = (number: number) =>
    navigate({
      to: "/mail/$box/settings",
      params: { box: String(number) },
    });
  const refresh = () =>
    queryClient.invalidateQueries(trpc.mailbox.list.pathFilter());
  const add = useMutation(
    trpc.mailbox.add.mutationOptions({
      onSuccess: async (made) => {
        setAddress("");
        await refresh();
        await open(made.box);
      },
      onError: (error) => toast.error(error.message),
    }),
  );
  const remove = useMutation(
    trpc.mailbox.remove.mutationOptions({
      onSuccess: async (_, input) => {
        const other = boxes.find((item) => item.box !== input.box)!;
        if (input.box === box) await open(other.box);
        await refresh();
      },
      onError: (error) => toast.error(error.message),
    }),
  );
  useKeys({ addAddress: () => field.current?.focus() });
  return (
    <SettingsSection
      title="Your e-mails"
      text="Each address has its own inbox, labels and settings. The number opens it from any page."
    >
      <ul className="-mx-3 flex flex-col">
        {boxes.map((item) => (
          <li key={item.box} className="flex h-10 items-center gap-3 px-3">
            <KeyHint keys={String(item.box)} />
            <Link
              to="/mail/$box/settings"
              params={{ box: String(item.box) }}
              className={cn(
                "hover:text-fg min-w-0 truncate text-sm transition-colors",
                item.box === box ? "text-fg font-medium" : "text-fg-muted",
              )}
            >
              {item.address}
            </Link>
            {item.empty && boxes.length > 1 ? (
              <ConfirmButton
                size="sm"
                variant="ghost"
                className="ml-auto"
                confirmLabel="Remove it"
                loading={remove.isPending}
                onConfirm={() => remove.mutate({ box: item.box })}
              >
                Remove
              </ConfirmButton>
            ) : null}
          </li>
        ))}
      </ul>
      {boxes.length < 9 ? (
        <form
          className="flex gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            add.mutate({ address: address.trim() });
          }}
        >
          <input
            ref={field}
            type="email"
            required
            value={address}
            onChange={(event) => setAddress(event.target.value)}
            placeholder="Another Gmail address"
            aria-label="Another Gmail address"
            className={cn(fieldLook, "h-10 max-w-80")}
          />
          <Button type="submit" className={softButton} loading={add.isPending}>
            Add
            <KeyHint id="addAddress" />
          </Button>
        </form>
      ) : null}
    </SettingsSection>
  );
}
