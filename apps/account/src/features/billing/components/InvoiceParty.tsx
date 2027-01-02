export function InvoiceParty({
  role,
  name,
  address,
  registryCode,
  vatId,
}: {
  role: string;
  name: string | null;
  address: string[];
  registryCode?: string;
  vatId: string | null;
}) {
  return (
    <div className="flex min-w-0 flex-col text-sm">
      <h2 className="text-fg-muted">{role}</h2>
      {name ? <p className="font-medium break-words">{name}</p> : null}
      {address.map((line) => (
        <p key={line} className="break-words">
          {line}
        </p>
      ))}
      {registryCode ? <p>Registry code {registryCode}</p> : null}
      {vatId ? <p>VAT ID {vatId}</p> : null}
    </div>
  );
}
