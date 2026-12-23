import { cn, inputClasses } from "@soroi/ui";
import { useSuspenseQuery } from "@tanstack/react-query";
import { useLocation, useNavigate, useSearch } from "@tanstack/react-router";
import { FOLDERS } from "~/features/threads/mail-search";
import { useTRPC } from "~/platform/trpc-client";

export function FolderSelect() {
  const trpc = useTRPC();
  const { data: labels } = useSuspenseQuery(trpc.threads.labels.queryOptions());
  const { folder, label } = useSearch({ from: "/_app/mail" });
  const inDrafts = useLocation().pathname.startsWith("/mail/drafts");
  const navigate = useNavigate();
  return (
    <select
      aria-label="Folder"
      value={
        inDrafts ? "drafts" : label ? `label:${label}` : (folder ?? "inbox")
      }
      onChange={(event) => {
        const { value } = event.target;
        if (value === "drafts") {
          void navigate({ to: "/mail/drafts" });
          return;
        }
        const folderId = FOLDERS.find((item) => item.id === value)?.id;
        void navigate({
          to: "/mail",
          search: value.startsWith("label:")
            ? { label: value.slice(6) }
            : { folder: folderId === "inbox" ? undefined : folderId },
        });
      }}
      className={cn(inputClasses, "h-9 w-auto max-w-48 lg:hidden")}
    >
      {FOLDERS.map((item) => (
        <option key={item.id} value={item.id}>
          {item.name}
        </option>
      ))}
      <option value="drafts">Drafts</option>
      {labels.length > 0 ? (
        <optgroup label="Labels">
          {labels.map((item) => (
            <option key={item.id} value={`label:${item.id}`}>
              {item.name}
            </option>
          ))}
        </optgroup>
      ) : null}
    </select>
  );
}
