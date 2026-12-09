import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { NewKeyResult } from "~/features/keys/components/NewKeyResult";
import { ProductToggle } from "~/features/keys/components/ProductToggle";
import { useTRPC } from "~/platform/trpc-client";
import { Button } from "~/ui/Button";
import { cn } from "~/ui/class-names";
import { inputClasses } from "~/ui/input-classes";

const PRODUCTS = [
  { id: "errors", label: "Errors", help: "Crash and bug reports. Public key." },
  { id: "analytics", label: "Analytics", help: "Page views. Public key." },
  { id: "issues", label: "Issues", help: "Create issues. Secret key." },
  { id: "email", label: "Email", help: "Send e-mail. Secret key." },
] as const;

type Created = { name: string; publicKey: string; secretKey: string };

export function NewKeyForm() {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const [created, setCreated] = useState<Created | null>(null);
  const create = useMutation(
    trpc.keys.create.mutationOptions({
      onSuccess: async (result) => {
        setCreated(result);
        await queryClient.invalidateQueries();
      },
    }),
  );
  if (created) {
    return <NewKeyResult created={created} onDone={() => setCreated(null)} />;
  }
  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        create.mutate({
          name: String(form.get("name")),
          products: form
            .getAll("products")
            .map(String)
            .filter((id) =>
              PRODUCTS.some((product) => product.id === id),
            ) as (typeof PRODUCTS)[number]["id"][],
        });
      }}
    >
      <input
        name="name"
        required
        maxLength={80}
        placeholder="Project name, e.g. Shop website"
        aria-label="Key name"
        className={cn(inputClasses, "h-10")}
      />
      <div className="grid gap-2 sm:grid-cols-2">
        {PRODUCTS.map((product) => (
          <ProductToggle
            key={product.id}
            name={product.id}
            label={product.label}
            help={product.help}
            defaultChecked
          />
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" loading={create.isPending}>
          Create key
        </Button>
        {create.error ? (
          <p className="text-danger text-sm">{create.error.message}</p>
        ) : null}
      </div>
    </form>
  );
}
