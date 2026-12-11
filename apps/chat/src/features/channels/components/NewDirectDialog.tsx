import { useState } from "react";
import { Avatar, cn, inputClasses, Modal } from "@soroi/ui";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import { useMembers } from "~/features/members/components/use-members";
import { useSession } from "~/features/session/components/use-session";
import { useTRPC } from "~/platform/trpc-client";

export function NewDirectDialog({ onClose }: { onClose: () => void }) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const session = useSession();
  const { members } = useMembers();
  const [text, setText] = useState("");
  const [index, setIndex] = useState(0);
  const words = text.trim().toLowerCase();
  const list = members.filter((member) =>
    `${member.name} ${member.email}`.toLowerCase().includes(words),
  );
  const at = Math.min(index, list.length - 1);
  const open = useMutation(
    trpc.channels.openDirect.mutationOptions({
      onSuccess: async ({ id }) => {
        await queryClient.invalidateQueries(trpc.channels.sidebar.pathFilter());
        onClose();
        await navigate({ to: "/c/$channelId", params: { channelId: id } });
      },
      onError: (error) => toast.error(error.message),
    }),
  );
  return (
    <Modal title="Direct message" onClose={onClose}>
      <input
        autoFocus
        value={text}
        onChange={(event) => {
          setText(event.target.value);
          setIndex(0);
        }}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown") {
            event.preventDefault();
            setIndex(Math.min(at + 1, list.length - 1));
          } else if (event.key === "ArrowUp") {
            event.preventDefault();
            setIndex(Math.max(at - 1, 0));
          } else if (event.key === "Enter" && list[at]) {
            event.preventDefault();
            open.mutate({ userId: list[at].userId });
          }
        }}
        placeholder="Name or e-mail"
        aria-label="Find a person"
        className={`${inputClasses} h-10`}
      />
      <ul className="-mx-2 flex max-h-80 flex-col overflow-y-auto">
        {list.map((member, i) => (
          <li key={member.userId}>
            <button
              type="button"
              disabled={open.isPending}
              onClick={() => open.mutate({ userId: member.userId })}
              onMouseEnter={() => setIndex(i)}
              className={cn(
                "rounded-control flex w-full cursor-pointer items-center gap-3 px-3 py-2 text-left",
                i === at && "bg-raised",
              )}
            >
              <Avatar
                name={member.name}
                email={member.email}
                color={member.color}
              />
              <span className="flex min-w-0 flex-col">
                <span className="truncate text-sm font-medium">
                  {member.name.trim() || member.email}
                  {member.userId === session.user.id ? (
                    <span className="text-fg-subtle font-normal"> (you)</span>
                  ) : null}
                </span>
                <span className="text-fg-subtle text-caption truncate">
                  {member.email}
                </span>
              </span>
            </button>
          </li>
        ))}
        {list.length === 0 ? (
          <li className="text-fg-subtle px-3 py-2 text-sm">
            Nobody in the workspace matches.
          </li>
        ) : null}
      </ul>
    </Modal>
  );
}
