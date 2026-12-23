import { buttonVariants, PageHeader } from "@soroi/ui";
import { useSuspenseQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Laptop } from "lucide-react";
import { VaultItems } from "~/features/items/components/VaultItems";
import { DownloadBackupButton } from "~/features/keys/components/DownloadBackupButton";
import { VaultGate } from "~/features/keys/components/VaultGate";
import { useTRPC } from "~/platform/trpc-client";

export function PersonalVaultPage() {
  const trpc = useTRPC();
  const { data } = useSuspenseQuery(trpc.e2e.sync.pull.queryOptions({}));
  const personal = data.vaults.find((vault) => vault.kind === "personal");
  return (
    <main className="mx-auto flex w-full max-w-5xl flex-col gap-6 px-4 py-8 sm:px-8">
      <PageHeader
        title="Personal"
        description="Your own passwords. Only you can open them, on any workspace."
        actions={
          <>
            <DownloadBackupButton />
            <Link
            to="/devices"
            className={buttonVariants({ variant: "secondary" })}
          >
            <Laptop />
            Devices
          </Link>
          </>
        }
      />
      <VaultGate>
        {(unlocked) =>
          personal ? (
            <VaultItems vaultId={personal.id} unlocked={unlocked} />
          ) : (
            <p className="text-fg-muted">
              Your personal vault is being made. Reload in a moment.
            </p>
          )
        }
      </VaultGate>
    </main>
  );
}
