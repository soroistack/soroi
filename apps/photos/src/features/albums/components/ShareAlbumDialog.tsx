import type { AlbumDetail } from "~/platform/router-types";
import { useState } from "react";
import { Button, cn, inputClasses, Modal } from "@soroi/ui";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Copy, Globe, Users } from "lucide-react";
import { toast } from "sonner";
import { useTRPC } from "~/platform/trpc-client";

const LEVELS = [
  { value: "none", label: "No access" },
  { value: "view", label: "Can look" },
  { value: "add", label: "Can add photos" },
] as const;

export function ShareAlbumDialog({
  album,
  onClose,
}: {
  album: AlbumDetail;
  onClose: () => void;
}) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const [copied, setCopied] = useState(false);
  const sharingKey = trpc.albums.sharing.queryKey({ id: album.id });
  const people = useQuery(trpc.albums.sharing.queryOptions({ id: album.id }));
  const settled = {
    onError: (error: { message: string }) => toast.error(error.message),
    onSettled: () => queryClient.invalidateQueries(),
  };
  const setShare = useMutation(
    trpc.albums.setShare.mutationOptions({
      ...settled,
      onMutate: ({ userId, level }) =>
        queryClient.setQueryData(sharingKey, (old) =>
          old?.map((row) => (row.userId === userId ? { ...row, level } : row)),
        ),
    }),
  );
  const setLink = useMutation(trpc.albums.setLink.mutationOptions(settled));
  const link = album.shareToken
    ? `${window.location.origin}/s/${album.shareToken}`
    : null;
  return (
    <Modal title="Share album" onClose={onClose}>
      <section className="flex flex-col gap-2">
        <h3 className="flex items-center gap-2 text-sm font-medium">
          <Users className="text-fg-subtle size-4" />
          People
        </h3>
        {people.isPending ? (
          <p className="text-fg-subtle text-sm">Loading…</p>
        ) : people.isError ? (
          <p className="text-danger text-sm">{people.error.message}</p>
        ) : people.data.length === 0 ? (
          <p className="text-fg-subtle text-caption">
            Nobody shares a workspace with you yet. Invite people in Soroi
            Account.
          </p>
        ) : (
          <ul className="flex max-h-72 flex-col gap-1 overflow-y-auto">
            {people.data.map((person) => (
              <li
                key={person.userId}
                className="bg-raised rounded-control flex items-center gap-3 px-3 py-2"
              >
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate text-sm">{person.name}</span>
                  <span className="text-fg-subtle text-2xs truncate">
                    {person.email}
                  </span>
                </span>
                <select
                  value={person.level}
                  aria-label={`Access for ${person.name}`}
                  onChange={(event) =>
                    setShare.mutate({
                      id: album.id,
                      userId: person.userId,
                      level: event.target
                        .value as (typeof LEVELS)[number]["value"],
                    })
                  }
                  className={cn(
                    inputClasses,
                    "h-9 w-40 shrink-0 cursor-pointer",
                  )}
                >
                  {LEVELS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </li>
            ))}
          </ul>
        )}
      </section>
      <div className="flex flex-col gap-2">
        <label className="flex cursor-pointer items-center gap-2 text-sm font-medium">
          <Globe className="text-fg-subtle size-4" />
          <span className="flex-1">Anyone with the link can look</span>
          <input
            type="checkbox"
            checked={Boolean(link)}
            onChange={(event) =>
              setLink.mutate({ id: album.id, link: event.target.checked })
            }
            className="accent-accent size-4"
          />
        </label>
        {link ? (
          <div className="flex gap-2">
            <input
              readOnly
              value={link}
              aria-label="Public link"
              className={cn(inputClasses, "h-10 font-mono text-xs")}
              onFocus={(event) => event.target.select()}
            />
            <Button
              onClick={() => {
                void navigator.clipboard
                  .writeText(link)
                  .then(() => setCopied(true));
              }}
            >
              {copied ? <Check /> : <Copy />}
              {copied ? "Copied" : "Copy"}
            </Button>
          </div>
        ) : (
          <p className="text-fg-subtle text-caption">
            The link shows the photos without a sign-in. Turn it off and the
            link stops working.
          </p>
        )}
      </div>
    </Modal>
  );
}
