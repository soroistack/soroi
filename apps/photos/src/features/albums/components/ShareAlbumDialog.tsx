import type { AlbumDetail } from "~/platform/router-types";
import { useState } from "react";
import { Button, cn, inputClasses, Modal } from "@soroi/ui";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Check, Copy, Globe, Users } from "lucide-react";
import { toast } from "sonner";
import { useTRPC } from "~/platform/trpc-client";

const ACCESS = [
  { value: "none", label: "Only me" },
  { value: "view", label: "Workspace members can look" },
  { value: "add", label: "Workspace members can look and add their photos" },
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
  const share = useMutation(
    trpc.albums.setSharing.mutationOptions({
      onSuccess: () => queryClient.invalidateQueries(),
      onError: (error) => toast.error(error.message),
    }),
  );
  const link = album.shareToken
    ? `${window.location.origin}/s/${album.shareToken}`
    : null;
  return (
    <Modal title="Share album" onClose={onClose}>
      <label className="flex flex-col gap-1.5">
        <span className="flex items-center gap-2 text-sm font-medium">
          <Users className="text-fg-subtle size-4" />
          In this workspace
        </span>
        <select
          value={album.workspaceAccess}
          onChange={(event) =>
            share.mutate({
              id: album.id,
              workspaceAccess: event.target
                .value as AlbumDetail["workspaceAccess"],
            })
          }
          className={cn(inputClasses, "h-10")}
        >
          {ACCESS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </label>
      <div className="flex flex-col gap-2">
        <label className="flex cursor-pointer items-center gap-2 text-sm font-medium">
          <Globe className="text-fg-subtle size-4" />
          <span className="flex-1">Anyone with the link can look</span>
          <input
            type="checkbox"
            checked={Boolean(link)}
            onChange={(event) =>
              share.mutate({ id: album.id, link: event.target.checked })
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
