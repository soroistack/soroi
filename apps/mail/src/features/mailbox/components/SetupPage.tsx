import { cn } from "@soroi/ui";
import { useSuspenseQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ImportSection } from "~/features/imports/components/ImportSection";
import { boxName } from "~/features/mailbox/box-name";
import { ForwardingSection } from "~/features/mailbox/components/ForwardingSection";
import { SendingSection } from "~/features/mailbox/components/SendingSection";
import { SettingsFrame } from "~/features/mailbox/components/SettingsFrame";
import { useBox } from "~/features/mailbox/components/use-box";
import { useTRPC } from "~/platform/trpc-client";

export function SetupPage() {
  const trpc = useTRPC();
  const box = useBox();
  const { data: boxes } = useSuspenseQuery(trpc.mailbox.list.queryOptions());
  return (
    <SettingsFrame page="Gmail setup" keys={["copyForwarding", "importFile"]}>
      <div className="flex flex-col gap-2">
        <p className="text-fg-muted">
          You do this once for each address. Everything below is for{" "}
          <span className="text-fg font-medium">
            {boxes.find((item) => item.box === box)?.address}
          </span>
          .
        </p>
        {boxes.length > 1 ? (
          <nav aria-label="Address" className="-mx-3 flex flex-wrap gap-1">
            {boxes.map((item) => (
              <Link
                key={item.box}
                to="/mail/$box/settings/setup"
                params={{ box: boxName(item.box) }}
                className={cn(
                  "rounded-control flex h-9 items-center px-3 text-sm transition-colors",
                  item.box === box
                    ? "bg-raised text-fg font-medium"
                    : "text-fg-muted hover:bg-raised/60 hover:text-fg",
                )}
              >
                {item.address}
              </Link>
            ))}
          </nav>
        ) : null}
      </div>
      <ForwardingSection />
      <SendingSection />
      <ImportSection />
    </SettingsFrame>
  );
}
