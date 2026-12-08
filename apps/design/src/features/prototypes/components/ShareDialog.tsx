import type { ShareAccess } from "~/features/prototypes/prototypes";
import { appUrl } from "@soroi/suite/urls";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Copy, Share2 } from "lucide-react";
import { toast } from "sonner";
import { copyText } from "~/features/sharing/clipboard";
import { SOROI_DOMAIN } from "~/platform/suite-domain";
import { useTRPC } from "~/platform/trpc-client";
import { Button } from "~/ui/Button";
import { Dialog } from "~/ui/Dialog";
import { inputClasses } from "~/ui/input-classes";

const ROWS: { access: ShareAccess; title: string; text: string }[] = [
  {
    access: "view",
    title: "View link",
    text: "Anyone with the link sees the board and the cursors on it. No account needed.",
  },
  {
    access: "edit",
    title: "Edit link",
    text: "People who open it signed in to Soroi can have their own agent change the board over MCP.",
  },
];

export function ShareDialog({
  prototypeId,
  shares,
}: {
  prototypeId: string;
  shares: { view: string | null; edit: string | null };
}) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const setShare = useMutation(
    trpc.prototypes.setShare.mutationOptions({
      onSuccess: (next) =>
        queryClient.setQueryData(
          trpc.prototypes.get.queryKey({ prototypeId }),
          (old) => old && { ...old, shares: next },
        ),
      onError: (error) => toast.error(error.message),
    }),
  );

  return (
    <Dialog
      title="Share this board"
      description="Turning a link off ends it for good, and takes the access away from the people who came in with it."
      trigger={
        <Button size="sm">
          <Share2 />
          Share
        </Button>
      }
    >
      <div className="flex flex-col gap-5">
        {ROWS.map((row) => {
          const token = shares[row.access];
          const pending =
            setShare.isPending && setShare.variables.access === row.access;
          const on = pending ? setShare.variables.on : token !== null;
          const url = token
            ? appUrl("design", SOROI_DOMAIN, `/s/${token}`)
            : null;
          return (
            <div key={row.access} className="flex flex-col gap-2">
              <label className="flex cursor-pointer items-start gap-3">
                <input
                  type="checkbox"
                  checked={on}
                  disabled={pending}
                  onChange={(event) =>
                    setShare.mutate({
                      prototypeId,
                      access: row.access,
                      on: event.target.checked,
                    })
                  }
                  className="accent-accent mt-1 size-4"
                />
                <span className="flex flex-col gap-0.5">
                  <span className="text-sm font-medium">{row.title}</span>
                  <span className="text-fg-muted text-caption">{row.text}</span>
                </span>
              </label>
              {url ? (
                <div className="flex gap-2 pl-7">
                  <input
                    readOnly
                    value={url}
                    aria-label={row.title}
                    onFocus={(event) => event.target.select()}
                    className={`${inputClasses} text-caption h-9 font-mono`}
                  />
                  <Button
                    size="sm"
                    onClick={() => copyText(url, "Link copied")}
                  >
                    <Copy />
                    Copy
                  </Button>
                </div>
              ) : null}
            </div>
          );
        })}
      </div>
    </Dialog>
  );
}
