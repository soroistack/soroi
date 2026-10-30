import { useState } from "react";
import {
  useMutation,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { Globe } from "lucide-react";
import { toast } from "sonner";
import { zoneNameSchema } from "~/features/dns/dns";
import { LaunchCard } from "~/features/home/components/LaunchCard";
import { ChoiceGroup } from "~/features/projects/components/ChoiceGroup";
import { useTRPC } from "~/platform/trpc-client";
import { Button } from "~/ui/Button";
import { buttonVariants } from "~/ui/button-variants";
import { CopyButton } from "~/ui/CopyButton";
import { Input } from "~/ui/Input";
import { Select } from "~/ui/Select";

const NO_SERVER = "none";

interface AddedDomain {
  id: string;
  name: string;
  nameservers: string[];
}

// Adds a domain the person owns, optionally points it at a server, then shows the nameservers to set.
export function DomainCard() {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const { data: servers } = useSuspenseQuery(trpc.servers.list.queryOptions());
  const plan = useMutation(trpc.dns.plan.mutationOptions());
  const [domain, setDomain] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [serverId, setServerId] = useState(NO_SERVER);
  const [added, setAdded] = useState<AddedDomain | null>(null);
  const [mode, setMode] = useState<"buy" | "own">("buy");
  const navigate = useNavigate();
  const targets = servers.filter((server) => server.ipv4 !== null);

  // Buying happens on the Domains page: search, prices for every ending, then the buy dialog.
  async function find() {
    const name = domain.trim().toLowerCase();
    if (!name) {
      setError("Type a name.");
      return;
    }
    setError(null);
    await navigate({ to: "/domains", search: { q: name } });
  }

  async function add() {
    if (mode === "buy") return find();
    const parsed = zoneNameSchema.safeParse(domain);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Enter a domain name.");
      return;
    }
    setError(null);
    try {
      const created = await plan.mutateAsync({
        operation: "zone.create",
        input: { name: parsed.data },
      });
      const zone = created.result as AddedDomain | null;
      if (!zone) throw new Error("Orbit could not add the domain.");
      const server = targets.find((entry) => entry.id === serverId);
      if (server?.ipv4) {
        await plan.mutateAsync({
          operation: "dns_record.set",
          input: {
            zoneId: zone.id,
            name: "@",
            type: "A",
            values: [server.ipv4],
          },
        });
        await plan.mutateAsync({
          operation: "dns_record.set",
          input: {
            zoneId: zone.id,
            name: "www",
            type: "CNAME",
            values: [`${zone.name}.`],
          },
        });
      }
      await queryClient.invalidateQueries({
        queryKey: trpc.dns.list.queryKey(),
      });
      setAdded(zone);
      setDomain("");
    } catch (failure) {
      toast.error(
        failure instanceof Error
          ? failure.message
          : "Orbit could not add the domain.",
      );
    }
  }

  if (added) {
    return (
      <LaunchCard
        icon={Globe}
        title="Domain"
        description={`${added.name} is on Orbit. Set these nameservers at the place you bought it.`}
        monthlyCents={0}
        action={
          <Link
            to="/domains/$zoneId"
            params={{ zoneId: added.id }}
            className={buttonVariants({ size: "sm" })}
          >
            Open domain
          </Link>
        }
      >
        <ul className="flex flex-col gap-1.5">
          {added.nameservers.map((nameserver) => (
            <li
              key={nameserver}
              className="bg-raised/60 rounded-control flex items-center justify-between gap-2 px-2.5 py-1.5"
            >
              <span className="text-fg truncate font-mono text-[0.8125rem]">
                {nameserver}
              </span>
              <CopyButton value={nameserver} label={nameserver} />
            </li>
          ))}
        </ul>
        <button
          type="button"
          onClick={() => setAdded(null)}
          className="text-fg-muted hover:text-fg cursor-pointer self-start text-[0.8125rem] underline-offset-4 hover:underline"
        >
          Add another domain
        </button>
      </LaunchCard>
    );
  }

  return (
    <LaunchCard
      icon={Globe}
      title="Domain"
      description={
        mode === "buy"
          ? "Find a free name and buy it. Orbit registers it in your name and hosts its DNS."
          : "Use a domain you own. Orbit hosts its DNS for free."
      }
      monthlyCents={0}
      action={
        <Button size="sm" onClick={() => void add()} loading={plan.isPending}>
          {mode === "buy" ? "Find domain" : "Add domain"}
        </Button>
      }
    >
      <ChoiceGroup
        label="Domain"
        id="home-domain-mode"
        value={mode}
        onChange={(next) => {
          setMode(next);
          setError(null);
        }}
        choices={[
          { value: "buy", label: "Buy a new domain" },
          { value: "own", label: "Use one I own" },
        ]}
      />
      <div className="flex flex-col gap-1.5">
        <Input
          aria-label="Domain name"
          placeholder={mode === "buy" ? "combobulator" : "example.com"}
          mono
          value={domain}
          aria-invalid={error ? true : undefined}
          onChange={(event) => setDomain(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") void add();
          }}
        />
        {error ? (
          <p className="text-danger text-[0.8125rem]" role="alert">
            {error}
          </p>
        ) : null}
      </div>
      {mode === "own" ? (
        <>
          <label htmlFor="home-domain-target" className="sr-only">
            Point it at
          </label>
          <Select
            id="home-domain-target"
            value={serverId}
            onValueChange={setServerId}
            items={[
              { value: NO_SERVER, label: "Don't point it anywhere yet" },
              ...targets.map((server) => ({
                value: server.id,
                label: `Point it at ${server.name}`,
                detail: server.ipv4 ?? undefined,
              })),
            ]}
          />
        </>
      ) : null}
    </LaunchCard>
  );
}
