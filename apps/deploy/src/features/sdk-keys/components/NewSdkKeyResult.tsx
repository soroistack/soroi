import { Button } from "~/ui/Button";
import { CommandSnippet } from "~/ui/CommandSnippet";

// The only time the secret key is shown. The database keeps its hash.
export function NewSdkKeyResult({
  created,
  onDone,
}: {
  created: { name: string; publicKey: string; secretKey: string };
  onDone: () => void;
}) {
  return (
    <div className="flex flex-col gap-3">
      <p className="text-fg text-sm">
        <span className="font-medium">{created.name}</span> is ready. Copy the
        secret key now: it is shown only once.
      </p>
      <CommandSnippet
        label="Public key: safe in browser code"
        code={created.publicKey}
      />
      <CommandSnippet
        label="Secret key: server only, e.g. SOROI_SECRET_KEY"
        code={created.secretKey}
      />
      <div>
        <Button onClick={onDone}>Done</Button>
      </div>
    </div>
  );
}
