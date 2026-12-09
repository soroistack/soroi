import { Button } from "~/ui/Button";
import { CodeBlock } from "~/ui/CodeBlock";

// The only time the secret key is shown. Account keeps its hash.
export function NewKeyResult({
  created,
  onDone,
}: {
  created: { name: string; publicKey: string; secretKey: string };
  onDone: () => void;
}) {
  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm">
        <span className="font-medium">{created.name}</span> is ready. Copy the
        secret key now: it is shown only once.
      </p>
      <CodeBlock
        label="public key"
        file="Public key: safe in browser code"
        code={created.publicKey}
      />
      <CodeBlock
        label="secret key"
        file="Secret key: server only, e.g. SOROI_SECRET_KEY"
        code={created.secretKey}
      />
      <div>
        <Button variant="secondary" onClick={onDone}>
          Done
        </Button>
      </div>
    </div>
  );
}
