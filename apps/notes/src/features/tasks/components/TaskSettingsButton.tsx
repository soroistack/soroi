import { useState } from "react";
import { Button } from "@soroi/ui";
import { Settings } from "lucide-react";
import { TaskSettingsDialog } from "~/features/tasks/components/TaskSettingsDialog";

export function TaskSettingsButton({
  backlogDays,
  label,
}: {
  backlogDays: number;
  label?: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button
        variant="ghost"
        size={label ? "sm" : "icon"}
        aria-label="Task settings"
        title="Task settings"
        onClick={() => setOpen(true)}
      >
        <Settings />
        {label}
      </Button>
      {open ? (
        <TaskSettingsDialog
          backlogDays={backlogDays}
          onClose={() => setOpen(false)}
        />
      ) : null}
    </>
  );
}
