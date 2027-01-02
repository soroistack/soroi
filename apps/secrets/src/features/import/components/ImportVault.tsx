import type { SkippedItem } from "@soroi/ui";
import type { Unlocked } from "~/features/keys/keys-store";
import { buttonVariants, ImportPanel } from "@soroi/ui";
import { useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { planPasswords } from "~/features/import/plan-passwords";
import {
  MAX_FILE_BYTES,
  readPasswordsCsv,
} from "~/features/import/read-passwords-csv";
import { decryptItems, saveItems } from "~/features/items/items-client";
import { openVault } from "~/features/keys/vault-keys";
import { useTRPC } from "~/platform/trpc-client";

const BATCH = 50;

export function ImportVault({
  vaultId,
  personal,
  unlocked,
}: {
  vaultId: string;
  personal: boolean;
  unlocked: Unlocked;
}) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const pull = trpc.e2e.sync.pull.queryOptions({});

  async function read(files: File[]) {
    const [file] = files;
    if (!file || !/\.(csv|txt)$/i.test(file.name))
      throw new Error(
        "Choose a CSV file. Other export files do not work here.",
      );
    if (file.size > MAX_FILE_BYTES)
      throw new Error("The file is larger than 10 MB.");
    const found = readPasswordsCsv(await file.text());
    // Reads the vault again, so the plan starts from the newest versions.
    const { vaults } = await queryClient.fetchQuery({ ...pull, staleTime: 0 });
    const vault = vaults.find((row) => row.id === vaultId);
    const open = vault && openVault(vault, unlocked.keys);
    if (!vault || !open) throw new Error("This vault does not open here yet.");
    const plan = await planPasswords(found, decryptItems(vault, open));

    async function run(onProgress: (done: number) => void) {
      const failed: SkippedItem[] = [];
      let done = 0;
      for (let at = 0; at < plan.changes.length; at += BATCH) {
        const changes = plan.changes.slice(at, at + BATCH);
        const results = await saveItems({
          vault: vault!,
          open: open!,
          changes,
        });
        results.forEach((result, index) => {
          if (result.status === "accepted") done++;
          else
            failed.push({
              name: changes[index]!.data.name,
              reason: result.reason,
            });
        });
        onProgress(done);
      }
      return failed;
    }

    return {
      counts: [
        { count: plan.created, one: "new item", other: "new items" },
        {
          count: plan.updated,
          one: "item to update from the file",
          other: "items to update from the file",
        },
        {
          count: plan.same,
          one: "item is here already",
          other: "items are here already",
        },
      ],
      notes: found.notes,
      skipped: plan.skipped,
      total: plan.changes.length,
      run: (onProgress: (done: number) => void) =>
        run(onProgress).finally(() =>
          queryClient.invalidateQueries({ queryKey: pull.queryKey }),
        ),
    };
  }

  const link = buttonVariants({ variant: "primary" });
  return (
    <ImportPanel
      accept=".csv,.txt,text/csv"
      hint="One CSV file up to 10 MB."
      read={read}
      finished={
        personal ? (
          <Link to="/personal" className={link}>
            Open the vault
          </Link>
        ) : (
          <Link
            to="/p/$projectId"
            params={{ projectId: vaultId }}
            className={link}
          >
            Open the vault
          </Link>
        )
      }
    />
  );
}
