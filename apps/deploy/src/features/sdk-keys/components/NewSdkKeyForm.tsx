import type { KeyProduct } from "@soroi/suite/project-keys";
import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { NewSdkKeyResult } from "~/features/sdk-keys/components/NewSdkKeyResult";
import { SDK_KEY_PRODUCTS } from "~/features/sdk-keys/sdk-keys";
import { useTRPC } from "~/platform/trpc-client";
import { Button } from "~/ui/Button";
import { Checkbox } from "~/ui/Checkbox";
import { Input } from "~/ui/Input";

interface Created {
  name: string;
  publicKey: string;
  secretKey: string;
}

export function NewSdkKeyForm() {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const [name, setName] = useState("");
  const [products, setProducts] = useState<KeyProduct[]>(
    SDK_KEY_PRODUCTS.map((product) => product.id),
  );
  const [created, setCreated] = useState<Created | null>(null);
  const create = useMutation(
    trpc.sdkKeys.create.mutationOptions({
      onSuccess: async (result) => {
        setCreated(result);
        setName("");
        await queryClient.invalidateQueries({
          queryKey: trpc.sdkKeys.list.queryKey(),
        });
      },
    }),
  );

  if (created) {
    return (
      <NewSdkKeyResult created={created} onDone={() => setCreated(null)} />
    );
  }

  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        create.mutate({ name, products });
      }}
    >
      <Input
        value={name}
        onChange={(event) => setName(event.target.value)}
        required
        maxLength={80}
        placeholder="Project name, e.g. Shop website"
        aria-label="Key name"
      />
      <div className="grid gap-2 sm:grid-cols-2">
        {SDK_KEY_PRODUCTS.map((product) => (
          <Checkbox
            key={product.id}
            checked={products.includes(product.id)}
            onCheckedChange={(checked) =>
              setProducts((current) =>
                checked
                  ? [...current, product.id]
                  : current.filter((id) => id !== product.id),
              )
            }
            className="rounded-control bg-raised/40 hover:bg-raised/70 has-data-checked:bg-ion/10 items-start px-3 py-2.5 transition-colors"
            label={
              <span className="flex min-w-0 flex-col">
                <span className="font-medium">{product.label}</span>
                <span className="text-fg-muted text-xs">{product.help}</span>
              </span>
            }
          />
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" variant="primary" loading={create.isPending}>
          Create key
        </Button>
        {create.error ? (
          <p className="text-danger text-sm">{create.error.message}</p>
        ) : null}
      </div>
    </form>
  );
}
