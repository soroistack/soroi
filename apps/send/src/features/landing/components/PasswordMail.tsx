// The e-mail with the link for a new password, as the customer reads it.
export function PasswordMail() {
  return (
    <div className="bg-raised/60 rounded-control flex flex-col items-start gap-3 p-4 text-sm">
      <div>
        <p className="font-semibold">Set a new password</p>
        <p className="text-fg-muted">Kask & Tamm Coffee</p>
      </div>
      <p>You asked for a new password. The link works for one hour.</p>
      <span className="rounded-control bg-accent text-accent-ink px-4 py-2 font-semibold">
        Set a password
      </span>
    </div>
  );
}
