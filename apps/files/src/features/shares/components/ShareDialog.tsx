import { useState } from "react";
import { Avatar, Button, Modal, cn, inputClasses } from "@soroi/ui";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Copy, X } from "lucide-react";
import { toast } from "sonner";
import { useTRPC } from "~/platform/trpc-client";

const selectClasses = cn(
  inputClasses,
  "bg-surface [&_option]:bg-surface [&_option]:text-fg h-9 w-auto pr-8",
);

export function ShareDialog({
  nodeId,
  name,
  kind,
  onClose,
}: {
  nodeId: string;
  name: string;
  kind: "folder" | "file";
  onClose: () => void;
}) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const shares = useQuery(trpc.shares.get.queryOptions({ nodeId }));
  const refresh = () =>
    Promise.all([
      queryClient.invalidateQueries(trpc.shares.get.pathFilter()),
      queryClient.invalidateQueries(trpc.nodes.pathFilter()),
    ]);
  const onError = (error: { message: string }) => toast.error(error.message);
  const setLink = useMutation(
    trpc.shares.setLink.mutationOptions({ onSuccess: refresh, onError }),
  );
  const setPerson = useMutation(
    trpc.shares.setPerson.mutationOptions({ onSuccess: refresh, onError }),
  );
  const [personId, setPersonId] = useState("");
  const [personRole, setPersonRole] = useState<"view" | "edit">("view");

  const data = shares.data;
  const url = data?.link
    ? `${window.location.origin}/s/${data.link.token}`
    : null;
  const editText =
    kind === "folder"
      ? "Anyone with the link can view and add files"
      : "Anyone with the link can view and upload a new version";

  return (
    <Modal title={`Share “${name}”`} onClose={onClose}>
      {!data ? (
        <p className="text-fg-muted text-sm">Loading…</p>
      ) : (
        <div className="flex flex-col gap-6">
          <section className="flex flex-col gap-3">
            <h3 className="text-sm font-medium">People in this workspace</h3>
            {data.people.length > 0 ? (
              <ul className="flex flex-col gap-1">
                {data.people.map((person) => (
                  <li
                    key={person.id}
                    className="rounded-control bg-raised/40 flex items-center gap-3 px-3 py-2 max-sm:flex-wrap"
                  >
                    <Avatar name={person.name} email={person.email} />
                    <span className="flex min-w-0 flex-1 flex-col max-sm:basis-1/2">
                      <span className="truncate text-sm">{person.name}</span>
                      <span className="text-fg-subtle text-caption truncate">
                        {person.email}
                      </span>
                    </span>
                    <select
                      aria-label={`Access of ${person.name}`}
                      value={person.role}
                      onChange={(event) =>
                        setPerson.mutate({
                          nodeId,
                          userId: person.id,
                          role: event.target.value as "view" | "edit",
                        })
                      }
                      className={cn(selectClasses, "max-sm:ml-10")}
                    >
                      <option value="view">Can view</option>
                      <option value="edit">Can edit</option>
                    </select>
                    <button
                      type="button"
                      aria-label={`Stop sharing with ${person.name}`}
                      onClick={() =>
                        setPerson.mutate({
                          nodeId,
                          userId: person.id,
                          role: null,
                        })
                      }
                      className="rounded-chip text-fg-subtle hover:bg-raised hover:text-fg grid size-8 cursor-pointer place-items-center"
                    >
                      <X className="size-4" />
                    </button>
                  </li>
                ))}
              </ul>
            ) : null}
            {data.candidates.length > 0 ? (
              <form
                className="flex flex-wrap gap-2"
                onSubmit={(event) => {
                  event.preventDefault();
                  if (!personId) return;
                  setPerson.mutate(
                    { nodeId, userId: personId, role: personRole },
                    { onSuccess: () => setPersonId("") },
                  );
                }}
              >
                <select
                  aria-label="Person"
                  value={personId}
                  onChange={(event) => setPersonId(event.target.value)}
                  className={cn(
                    selectClasses,
                    "min-w-0 flex-1 max-sm:basis-full",
                  )}
                >
                  <option value="">Pick a person…</option>
                  {data.candidates.map((person) => (
                    <option key={person.id} value={person.id}>
                      {person.name} ({person.email})
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Access"
                  value={personRole}
                  onChange={(event) =>
                    setPersonRole(event.target.value as "view" | "edit")
                  }
                  className={selectClasses}
                >
                  <option value="view">Can view</option>
                  <option value="edit">Can edit</option>
                </select>
                <Button
                  type="submit"
                  size="sm"
                  className="h-9"
                  disabled={!personId}
                >
                  Share
                </Button>
              </form>
            ) : data.people.length === 0 ? (
              <p className="text-fg-muted text-sm">
                You are the only person in this workspace. Invite people in
                Soroi Account to share with them.
              </p>
            ) : null}
          </section>

          <section className="flex flex-col gap-3">
            <h3 className="text-sm font-medium">Link</h3>
            <select
              aria-label="Link access"
              value={data.link?.role ?? "off"}
              disabled={setLink.isPending}
              onChange={(event) => {
                const value = event.target.value;
                setLink.mutate({
                  nodeId,
                  role: value === "off" ? null : (value as "view" | "edit"),
                });
              }}
              className={cn(selectClasses, "w-full")}
            >
              <option value="off">Off: only the people above</option>
              <option value="view">Anyone with the link can view</option>
              <option value="edit">{editText}</option>
            </select>
            {url ? (
              <div className="flex gap-2">
                <input
                  readOnly
                  value={url}
                  aria-label="Share link"
                  onFocus={(event) => event.target.select()}
                  className={`${inputClasses} h-10 font-mono`}
                />
                <Button
                  onClick={() =>
                    navigator.clipboard.writeText(url).then(
                      () => toast.success("Link copied"),
                      () => toast.error("Could not copy."),
                    )
                  }
                >
                  <Copy />
                  Copy
                </Button>
              </div>
            ) : null}
            <p className="text-fg-subtle text-caption">
              The link needs no account. Turning it off kills it for good; a new
              link gets a new address.
            </p>
          </section>
        </div>
      )}
    </Modal>
  );
}
