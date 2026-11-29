import { useState } from "react";
import { DeleteWorkspaceModal } from "~/features/workspace/components/DeleteWorkspaceModal";
import { Button } from "~/ui/Button";
import { SettingRow } from "~/ui/SettingRow";

export function DeleteWorkspaceRow({
  name,
  memberCount,
}: {
  name: string;
  memberCount: number;
}) {
  const [open, setOpen] = useState(false);
  return (
    <SettingRow
      label={`Delete ${name}`}
      value="Deletes the workspace and its data in every Soroi app."
      action={
        <Button variant="danger" size="sm" onClick={() => setOpen(true)}>
          Delete workspace
        </Button>
      }
    >
      {open ? (
        <DeleteWorkspaceModal
          name={name}
          memberCount={memberCount}
          onClose={() => setOpen(false)}
        />
      ) : null}
    </SettingRow>
  );
}
