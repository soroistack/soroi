import { useState } from "react";
import { DeleteAccountModal } from "~/features/profile/components/DeleteAccountModal";
import { Button } from "~/ui/Button";
import { SettingRow } from "~/ui/SettingRow";

export function DeleteAccountRow({
  email,
  hasPassword,
}: {
  email: string;
  hasPassword: boolean;
}) {
  const [open, setOpen] = useState(false);
  return (
    <SettingRow
      label="Removes you from every Soroi app"
      value="Make someone else the owner of shared workspaces first."
      action={
        <Button variant="danger" size="sm" onClick={() => setOpen(true)}>
          Delete account
        </Button>
      }
    >
      {open ? (
        <DeleteAccountModal
          email={email}
          hasPassword={hasPassword}
          onClose={() => setOpen(false)}
        />
      ) : null}
    </SettingRow>
  );
}
