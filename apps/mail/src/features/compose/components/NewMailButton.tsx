import { Button } from "@soroi/ui";
import { PencilLine } from "lucide-react";
import { useCreateDraft } from "~/features/compose/components/use-create-draft";
import { KeyHint } from "~/features/shortcuts/components/KeyHint";

export function NewMailButton() {
  const create = useCreateDraft();
  return (
    <Button
      variant="primary"
      size="sm"
      loading={create.isPending}
      onClick={() => create.start({})}
    >
      <PencilLine />
      New mail
      <KeyHint id="compose" />
    </Button>
  );
}
