import type { PublishingState } from "~/features/publishing/server/service";
import { countLabel } from "~/features/projects/count-label";

export function KeptPrivate({ kept }: { kept: PublishingState["kept"] }) {
  const parts = [
    kept.endpoints > 0 && countLabel(kept.endpoints, "endpoint"),
    kept.flows > 0 && countLabel(kept.flows, "guide"),
    kept.servers.length > 0 &&
      `${kept.servers.length === 1 ? "the server" : "the servers"} ${kept.servers.join(", ")}`,
    kept.cases > 0 && countLabel(kept.cases, "test case"),
    kept.sources > 0 &&
      countLabel(kept.sources, "link to the code", "links to the code"),
    kept.inside > 0 &&
      countLabel(
        kept.inside,
        "step inside your system",
        "steps inside your system",
      ),
    kept.watched > 0 && countLabel(kept.watched, "watched folder"),
  ].filter((part) => part !== false);
  return (
    <section className="flex flex-col gap-2">
      <h2 className="text-lg font-semibold">Stays private</h2>
      <p className="text-fg-muted max-w-prose">
        {parts.length > 0
          ? `${parts.join(", ")}.`
          : "This API has nothing that the page leaves out."}{" "}
        Test cases, links to the code and inside steps never go out.
      </p>
    </section>
  );
}
