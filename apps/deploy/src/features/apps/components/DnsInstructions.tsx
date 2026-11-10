import { apexOf, recordNameIn } from "~/features/apps/dns-record";
import { CopyButton } from "~/ui/CopyButton";

export function DnsInstructions({
  domain,
  ipv4,
}: {
  domain: string;
  ipv4: string;
}) {
  const zone = apexOf(domain);
  const name = recordNameIn(domain, zone);

  return (
    <div className="flex flex-col gap-3">
      <div className="bg-canvas/60 border-line rounded-control grid grid-cols-[4rem_minmax(0,1fr)_minmax(0,1fr)_auto] items-center gap-x-2 gap-y-1 border px-3 py-2 font-mono text-xs">
        <span className="text-fg-subtle">Type</span>
        <span className="text-fg-subtle">Name</span>
        <span className="text-fg-subtle">Value</span>
        <span />
        <span className="text-fg">A</span>
        <span className="text-fg truncate">{name}</span>
        <span className="text-fg">{ipv4}</span>
        <CopyButton value={ipv4} label="IPv4 address" />
      </div>
      <ol className="text-fg-muted flex list-decimal flex-col gap-1 pl-5 text-[0.8125rem]">
        <li>
          Sign in at{" "}
          <a
            href="https://www.veebimajutus.ee"
            target="_blank"
            rel="noreferrer"
            className="text-fg underline"
          >
            veebimajutus.ee
          </a>{" "}
          and open the DNS records of <span className="text-fg">{zone}</span>.
        </li>
        <li>
          Find the A record with name{" "}
          <span className="text-fg font-mono">{name}</span>. If it exists, it
          points at your old server: change its value to{" "}
          <span className="text-fg font-mono">{ipv4}</span>. If it does not
          exist, add it.
        </li>
        <li>
          Delete any AAAA or CNAME record with the same name. It would send some
          visitors elsewhere.
        </li>
        <li>
          Save. Orbit checks the domain every 5 minutes and turns on HTTPS when
          it points here. It usually takes a few minutes, at most a day.
        </li>
      </ol>
    </div>
  );
}
