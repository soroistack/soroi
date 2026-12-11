import { cn } from "~/ui/class-names";
import { inputClasses } from "~/ui/input-classes";

export function WorkspaceSelect({
  workspaces,
  value,
  disabled,
  allWorkspaces,
  onChange,
}: {
  workspaces: { workspaceId: string; workspaceName: string }[];
  value: string | null;
  disabled?: boolean;
  allWorkspaces?: boolean;
  onChange: (workspaceId: string) => void;
}) {
  return (
    <select
      aria-label="Workspace"
      value={value ?? ""}
      disabled={disabled}
      onChange={(event) => onChange(event.target.value)}
      className={cn(
        inputClasses,
        "[&_option]:bg-surface [&_option]:text-fg h-8 w-56",
      )}
    >
      {allWorkspaces ? (
        <option value="" disabled>
          All workspaces
        </option>
      ) : null}
      {workspaces.map((workspace) => (
        <option key={workspace.workspaceId} value={workspace.workspaceId}>
          {workspace.workspaceName}
        </option>
      ))}
    </select>
  );
}
