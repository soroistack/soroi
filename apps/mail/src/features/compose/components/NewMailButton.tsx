import { Button } from "@soroi/ui";
import { PencilLine } from "lucide-react";
import { useCreateDraft } from "~/features/compose/components/use-create-draft";

export function NewMailButton({
  size,
  className,
}: {
  size?: "sm" | "md";
  className?: string;
}) {
  const create = useCreateDraft();
  return (
    <Button
      variant="primary"
      size={size}
      className={className}
      loading={create.isPending}
      onClick={() => create.mutate({})}
    >
      <PencilLine />
      New mail
    </Button>
  );
}
