import { appUrl } from "@soroi/suite/urls";
import { SOROI_DOMAIN } from "~/platform/suite-domain";
import { CopyButton } from "~/ui/CopyButton";
import { panel } from "~/ui/panel";

const EXAMPLE_CODE = `import { createSoroi } from "@soroi/sdk/client"
import { feedback } from "@soroi/sdk/feedback"

const soroi = createSoroi({
  publicKey: "pk_...",
  use: [feedback()],
})

await soroi.feedback.send({ kind: "bug", message, email })`;

export function FeedbackExample() {
  return (
    <>
      <p className="text-fg-muted text-sm">
        To add it to your app, install @soroi/sdk and send what the person
        writes. The kind is bug or idea. The public key is on the{" "}
        <a
          href={appUrl("deploy", SOROI_DOMAIN, "/sdk-keys")}
          className="text-accent transition-colors hover:underline"
        >
          SDK keys page in Soroi Deploy
        </a>
        .
      </p>
      <div className={`${panel} flex items-start gap-2 p-2 pl-4`}>
        <pre className="min-w-0 flex-1 overflow-x-auto py-1 font-mono text-sm leading-6">
          {EXAMPLE_CODE}
        </pre>
        <CopyButton text={EXAMPLE_CODE} label="Copy example" />
      </div>
    </>
  );
}
