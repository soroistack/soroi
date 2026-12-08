import { Button } from "@soroi/ui";
import { Plus } from "lucide-react";
import { useCreatePage } from "~/features/pages/components/use-create-page";

export function NewPageButton({
  className,
  compact = false,
}: {
  className?: string;
  compact?: boolean;
}) {
  const { createPage, preload } = useCreatePage();
  return (
    <Button
      variant={compact ? "ghost" : "primary"}
      size={compact ? "icon" : "sm"}
      className={className}
      aria-label={compact ? "New page" : undefined}
      title={compact ? "New page" : undefined}
      onPointerEnter={preload}
      onPointerDown={preload}
      onClick={() => createPage({ open: true })}
    >
      <Plus />
      {compact ? null : "New page"}
    </Button>
  );
}
