import type { MailSearch } from "~/features/threads/mail-search";
import { useEffect } from "react";
import { useSuspenseQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useCreateDraft } from "~/features/compose/components/use-create-draft";
import { addressTabs } from "~/features/mailbox/address-tabs";
import { boxName } from "~/features/mailbox/box-name";
import { useBox } from "~/features/mailbox/components/use-box";
import { onPress } from "~/features/shortcuts/bindings";
import { useKeys } from "~/features/shortcuts/use-keys";
import { useChangeThreads } from "~/features/threads/components/use-change-threads";
import { folderSearch } from "~/features/threads/mail-search";
import { useTRPC } from "~/platform/trpc-client";

export function useShellKeys({
  openCommands,
  openHelp,
}: {
  openCommands: (startText: string) => void;
  openHelp: () => void;
}) {
  const trpc = useTRPC();
  const navigate = useNavigate();
  const box = useBox();
  const params = { box: boxName(box) };
  const { data: boxes } = useSuspenseQuery(trpc.mailbox.list.queryOptions());
  const create = useCreateDraft();
  const { undo } = useChangeThreads();
  const show = (search: MailSearch) =>
    void navigate({ to: "/mail/$box", params, search });
  const toBox = (number: number) => () =>
    void navigate({ to: "/mail/$box", params: { box: boxName(number) } });

  useKeys({
    palette: () => openCommands(""),
    help: openHelp,
    undo,
    compose: () => create.start({}),
    search: () => {
      const fields =
        document.querySelectorAll<HTMLInputElement>("input[type=search]");
      const field = [...fields].find((item) => item.offsetParent);
      if (field) field.focus();
      else openCommands("");
    },
    inbox: () => show(folderSearch("inbox")),
    sent: () => show(folderSearch("sent")),
    archived: () => show(folderSearch("archive")),
    spammed: () => show(folderSearch("spam")),
    trashed: () => show(folderSearch("trash")),
    drafts: () => void navigate({ to: "/mail/$box/drafts", params }),
    settings: () => void navigate({ to: "/mail/$box/settings", params }),
    labels: () => openCommands("Label "),
    ...Object.fromEntries(
      addressTabs(boxes).map((item) => [item.key, toBox(item.box)]),
    ),
  });

  useEffect(() => {
    window.addEventListener("keydown", onPress);
    return () => window.removeEventListener("keydown", onPress);
  }, []);
}
