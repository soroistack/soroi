import { TextField } from "@soroi/ui";

export function MasterPasswordField({
  label = "Master password",
  name,
  autoFocus,
  newPassword = false,
}: {
  label?: string;
  name: string;
  autoFocus?: boolean;
  newPassword?: boolean;
}) {
  return (
    <TextField
      label={label}
      name={name}
      type="password"
      required
      minLength={newPassword ? 10 : 1}
      autoFocus={autoFocus}
      autoComplete={newPassword ? "new-password" : "current-password"}
    />
  );
}
