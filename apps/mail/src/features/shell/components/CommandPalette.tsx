import type { SuiteAppId } from "@soroi/suite";
import type { PickerRow } from "~/features/shell/components/Picker";
import type { KeyGroup, KeyId } from "~/features/shortcuts/keys";
import { useAppList } from "@soroi/ui";
import { useSuspenseQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { AtSign, LayoutGrid, Search, Tag } from "lucide-react";
import { useBox } from "~/features/mailbox/components/use-box";
import { Picker } from "~/features/shell/components/Picker";
import { handlerOf } from "~/features/shortcuts/bindings";
import { KEY_IDS, keyInfo } from "~/features/shortcuts/keys";
import { SOROI_DOMAIN } from "~/platform/suite-domain";
import { useTRPC } from "~/platform/trpc-client";

// What the open page can do comes first.
const ORDER: KeyGroup[] = [
  "Writing",
  "Mail, picked or open",
  "An open mail",
  "In a list",
  "Settings",
  "Anywhere",
  "Go to",
];
const LEFT_OUT = new Set<KeyId>(["palette", "back", "down", "up", "open"]);
// The addresses have rows of their own.
const isAccount = (id: KeyId) => /^box\d$/.test(id);
const ICON = "text-fg-subtle size-4 shrink-0";

export function CommandPalette({
  startText,
  pinnedApps,
  onClose,
}: {
  startText: string;
  pinnedApps: SuiteAppId[];
  onClose: () => void;
}) {
  const trpc = useTRPC();
  const box = useBox();
  const navigate = useNavigate();
  const { data: boxes } = useSuspenseQuery(trpc.mailbox.list.queryOptions());
  const { data: labels } = useSuspenseQuery(
    trpc.threads.labels.queryOptions({ box }),
  );
  const apps = useAppList("mail", SOROI_DOMAIN, pinnedApps, true);

  const rowsFor = (text: string): PickerRow[] => {
    const words = text.toLowerCase().split(/\s+/).filter(Boolean);
    const matches = (value: string) =>
      words.every((word) => value.toLowerCase().includes(word));
    const commands = ORDER.flatMap((group) =>
      KEY_IDS.filter(
        (id) =>
          keyInfo(id).group === group &&
          !LEFT_OUT.has(id) &&
          !isAccount(id) &&
          handlerOf(id),
      ),
    ).map((id) => ({
      id,
      name:
        keyInfo(id).group === "Go to"
          ? `Go to ${keyInfo(id).label}`
          : keyInfo(id).label,
      keys: keyInfo(id).keys[0],
      run: () => handlerOf(id)?.(),
    }));
    const search = {
      id: "search-text",
      name: `Search mail for "${text}"`,
      icon: <Search className={ICON} />,
      run: () =>
        void navigate({
          to: "/mail/$box",
          params: { box: String(box) },
          search: { q: text },
        }),
    };
    return [
      ...commands.filter((row) => matches(row.name)),
      ...boxes
        .filter((item) => item.box !== box && matches(item.address))
        .map((item) => ({
          id: `box-${item.box}`,
          name: item.address,
          detail: item.unread > 0 ? `${item.unread} unread` : undefined,
          icon: <AtSign className={ICON} />,
          keys: String(item.box),
          run: () =>
            void navigate({
              to: "/mail/$box",
              params: { box: String(item.box) },
            }),
        })),
      ...labels
        .filter((label) => matches(`Label ${label.name}`))
        .map((label) => ({
          id: label.id,
          name: label.name,
          detail: "Label",
          icon: <Tag className={ICON} />,
          run: () =>
            void navigate({
              to: "/mail/$box",
              params: { box: String(box) },
              search: { label: label.id },
            }),
        })),
      ...(text ? [search] : []),
      ...apps.links
        .filter((link) => !link.current && matches(`${link.name} ${link.job}`))
        .map((link) => ({
          id: `app-${link.id}`,
          name: link.name,
          detail: link.job,
          icon: link.logo ? (
            <img src={link.logo} alt="" className="size-4 rounded-sm" />
          ) : (
            <LayoutGrid className={ICON} />
          ),
          run: () => window.location.assign(link.href),
        })),
    ];
  };

  return (
    <Picker
      title="Commands"
      placeholder="Command, label, address or app"
      startText={startText}
      rowsFor={rowsFor}
      onClose={onClose}
    />
  );
}
