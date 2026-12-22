import { useState } from "react";
import { cn, inputClasses, PageHeader } from "@soroi/ui";
import { useSuspenseQuery } from "@tanstack/react-query";
import { useSearch } from "@tanstack/react-router";
import { ImportVault } from "~/features/import/components/ImportVault";
import { VaultGate } from "~/features/keys/components/VaultGate";
import { useTRPC } from "~/platform/trpc-client";

export function ImportPage() {
  const trpc = useTRPC();
  const { data } = useSuspenseQuery(trpc.e2e.sync.pull.queryOptions({}));
  const search = useSearch({ from: "/_app/import" });
  const vaults = data.vaults
    .filter((vault) => vault.canEdit && !vault.rotateDue)
    .sort(
      (a, b) =>
        Number(b.kind === "personal") - Number(a.kind === "personal") ||
        a.name.localeCompare(b.name),
    );
  const [picked, setPicked] = useState(search.vault);
  const vault = vaults.find((row) => row.id === picked) ?? vaults[0];

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-col gap-8 px-4 py-8 sm:px-8">
      <PageHeader
        title="Import passwords"
        description="Bring your logins from another password manager as a CSV file. They are encrypted before they leave this browser."
      />
      <VaultGate>
        {(unlocked) =>
          vault ? (
            <>
              <label className="flex max-w-xs flex-col gap-1.5">
                <span className="text-sm font-medium">Import into</span>
                <select
                  value={vault.id}
                  onChange={(event) => setPicked(event.target.value)}
                  className={cn(
                    inputClasses,
                    "bg-surface text-fg h-10 cursor-pointer",
                  )}
                >
                  {vaults.map((row) => (
                    <option
                      key={row.id}
                      value={row.id}
                      className="bg-surface text-fg"
                    >
                      {row.kind === "personal" ? "Personal" : row.name}
                    </option>
                  ))}
                </select>
              </label>
              <ImportVault
                key={vault.id}
                vaultId={vault.id}
                personal={vault.kind === "personal"}
                unlocked={unlocked}
              />
            </>
          ) : (
            <p className="text-fg-muted">
              There is no vault you can add items to yet.
            </p>
          )
        }
      </VaultGate>
      <dl className="grid max-w-prose gap-5 text-sm">
        <div>
          <dt className="font-medium">After the import</dt>
          <dd className="text-fg-muted">
            Delete the CSV file and empty the trash of your computer. Everyone
            who opens the file can read your passwords.
          </dd>
        </div>
        <div>
          <dt className="font-medium">Which apps work</dt>
          <dd className="text-fg-muted">
            Bitwarden, 1Password, LastPass, Chrome, Edge, Firefox, Safari and
            others that export a CSV file. Look for Export in the settings of
            the app. In 1Password and Bitwarden, choose CSV as the format.
          </dd>
        </div>
        <div>
          <dt className="font-medium">A second import</dt>
          <dd className="text-fg-muted">
            Logins that came in before are updated, not doubled. Items you
            changed here stay as they are.
          </dd>
        </div>
      </dl>
    </main>
  );
}
