import { useSuspenseQuery } from "@tanstack/react-query";
import { AddSshKeyDialog } from "~/features/ssh-keys/components/AddSshKeyDialog";
import { ManagersOnly } from "~/features/workspaces/components/ManagersOnly";
import { useTRPC } from "~/platform/trpc-client";
import { Checkbox } from "~/ui/Checkbox";

interface SshKeyPickerProps {
  value: string[];
  onChange: (ids: string[]) => void;
}

export function SshKeyPicker({ value, onChange }: SshKeyPickerProps) {
  const trpc = useTRPC();
  const { data: keys } = useSuspenseQuery(trpc.sshKeys.list.queryOptions());

  return (
    <div className="flex flex-col gap-3">
      {keys.length === 0 ? (
        <p className="text-fg-muted text-sm">
          Soroi Deploy never sets a root password, so you need a key to log in.
        </p>
      ) : (
        <ul className="flex flex-col gap-2">
          {keys.map((key) => (
            <li
              key={key.id}
              className="rounded-control border-line bg-raised/35 border px-3.5 py-2.5"
            >
              <Checkbox
                checked={value.includes(key.id)}
                onCheckedChange={(checked) =>
                  onChange(
                    checked
                      ? [...value, key.id]
                      : value.filter((id) => id !== key.id),
                  )
                }
                label={
                  <span className="flex min-w-0 flex-col">
                    <span className="text-fg">{key.name}</span>
                    <span className="text-fg-subtle truncate font-mono text-xs">
                      {key.algorithm ?? "key"} · {key.fingerprint}
                    </span>
                  </span>
                }
                className="w-full"
              />
            </li>
          ))}
        </ul>
      )}
      <div>
        <ManagersOnly note="An owner or admin can add a key.">
          <AddSshKeyDialog
            variant={keys.length === 0 ? "primary" : "secondary"}
            onAdded={(id) =>
              onChange([...value.filter((entry) => entry !== id), id])
            }
          />
        </ManagersOnly>
      </div>
    </div>
  );
}
