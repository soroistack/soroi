import type { SocialNetwork } from "~/features/social/network";
import { useState } from "react";
import {
  Button,
  ConfirmButton,
  buttonVariants,
  cn,
  inputClasses,
} from "@soroi/ui";
import {
  useMutation,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query";
import { ArrowUpRight } from "lucide-react";
import { toast } from "sonner";
import { SocialMark } from "~/features/social/components/SocialMark";
import {
  SOCIAL_NETWORKS,
  profileUrl,
  socialNetworkName,
} from "~/features/social/network";
import { useTRPC } from "~/platform/trpc-client";

export function ProfilesSection() {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const { data } = useSuspenseQuery(trpc.social.profiles.queryOptions());
  const [network, setNetwork] = useState<SocialNetwork>("x");
  const [handle, setHandle] = useState("");
  const add = useMutation(
    trpc.social.addProfile.mutationOptions({
      onSuccess: async () => {
        setHandle("");
        await queryClient.invalidateQueries();
      },
      onError: (error) => toast.error(error.message),
    }),
  );
  const remove = useMutation(
    trpc.social.removeProfile.mutationOptions({
      onSuccess: () => queryClient.invalidateQueries(),
      onError: (error) => toast.error(error.message),
    }),
  );
  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        <h2 className="font-medium">Social accounts</h2>
        <p className="text-fg-muted text-sm">
          Sign in to them in Rove. Your agent posts from there what you approve.
          X and LinkedIn can suspend accounts that a browser agent posts from.
        </p>
      </div>
      {data.length > 0 ? (
        <ul className="rounded-panel bg-surface divide-line divide-y">
          {data.map((profile) => (
            <li key={profile.id} className="flex items-center gap-3 px-5 py-3">
              <SocialMark network={profile.network} />
              <div className="flex min-w-0 flex-1 flex-col">
                <span className="truncate font-medium">{profile.handle}</span>
                <span className="text-fg-subtle text-caption">
                  {socialNetworkName[profile.network]}
                </span>
              </div>
              <a
                href={profileUrl(profile.network, profile.handle)}
                target="_blank"
                rel="noreferrer"
                className={buttonVariants({ size: "sm", variant: "ghost" })}
              >
                Open
                <ArrowUpRight />
              </a>
              <ConfirmButton
                size="sm"
                variant="ghost"
                confirmLabel="Remove it"
                disabled={remove.isPending}
                onConfirm={() => remove.mutate({ profileId: profile.id })}
              >
                Remove
              </ConfirmButton>
            </li>
          ))}
        </ul>
      ) : null}
      <form
        className="flex flex-wrap gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          add.mutate({ network, handle });
        }}
      >
        <select
          value={network}
          onChange={(event) => setNetwork(event.target.value as SocialNetwork)}
          aria-label="Network"
          className={cn(inputClasses, "h-10 w-40")}
        >
          {SOCIAL_NETWORKS.map((id) => (
            <option key={id} value={id}>
              {socialNetworkName[id]}
            </option>
          ))}
        </select>
        <input
          value={handle}
          onChange={(event) => setHandle(event.target.value)}
          placeholder="Account name"
          aria-label="Account name"
          maxLength={80}
          className={cn(inputClasses, "h-10 w-56")}
        />
        <Button type="submit" disabled={add.isPending || handle.trim() === ""}>
          Add
        </Button>
      </form>
    </section>
  );
}
