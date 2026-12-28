import { useRef } from "react";
import { Button } from "@soroi/ui";
import {
  useMutation,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query";
import { Upload } from "lucide-react";
import { toast } from "sonner";
import { fileSize } from "~/features/attachments/file-size";
import { ImportRow } from "~/features/imports/components/ImportRow";
import { uploadMbox } from "~/features/imports/upload-mbox";
import { SettingsSection } from "~/features/mailbox/components/SettingsSection";
import { useBox } from "~/features/mailbox/components/use-box";
import { softButton } from "~/features/shell/look";
import { KeyHint } from "~/features/shortcuts/components/KeyHint";
import { useKeys } from "~/features/shortcuts/use-keys";
import { useTRPC } from "~/platform/trpc-client";

export function ImportSection() {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const box = useBox();
  const picker = useRef<HTMLInputElement>(null);
  const { data: imports } = useSuspenseQuery(
    trpc.imports.list.queryOptions({ box }),
  );
  const { data: storage } = useSuspenseQuery(
    trpc.mailbox.storage.queryOptions({ box }),
  );
  const refresh = () =>
    void queryClient.invalidateQueries(trpc.imports.pathFilter());
  const start = useMutation(
    trpc.imports.start.mutationOptions({ onSuccess: refresh }),
  );
  const upload = async (file: File) => {
    try {
      const started = await start.mutateAsync({
        box,
        name: file.name,
        size: file.size,
      });
      await uploadMbox(box, file, started, refresh);
    } catch (error) {
      toast.error((error as Error).message);
    }
  };
  useKeys({ importFile: () => picker.current?.click() });
  return (
    <SettingsSection
      title="Old mail"
      text="Bring in your whole Gmail from Google Takeout. Mail you already have here is left out, so you can import again at any time."
    >
      <ul className="text-fg-muted flex list-disc flex-col gap-1 pl-5 text-sm">
        <li>
          Open{" "}
          <a
            href="https://takeout.google.com"
            target="_blank"
            rel="noreferrer"
            className="text-accent hover:text-fg underline underline-offset-2 transition-colors"
          >
            Google Takeout
          </a>
          , press Deselect all, tick only Mail, and create the export.
        </li>
        <li>Google sends you a link to a zip file. Unpack it.</li>
        <li>
          Pick the file that ends in .mbox. Keep this tab open while it uploads.
        </li>
      </ul>
      <input
        ref={picker}
        type="file"
        accept=".mbox,application/mbox"
        hidden
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (!file) return;
          if (!/\.mbox$/i.test(file.name))
            toast.error("Pick the .mbox file from inside the zip.");
          else if (file.size > 0) void upload(file);
        }}
      />
      <div className="flex flex-wrap items-center gap-3">
        <Button
          className={softButton}
          loading={start.isPending}
          onClick={() => picker.current?.click()}
        >
          <Upload />
          Import an .mbox file
          <KeyHint id="importFile" />
        </Button>
        <span className="text-fg-subtle text-sm">
          {fileSize(storage.used)} of {fileSize(storage.quota)} used
        </span>
      </div>
      {imports.length > 0 ? (
        <ul className="flex flex-col gap-3">
          {imports.map((item) => (
            <ImportRow key={item.id} item={item} />
          ))}
        </ul>
      ) : null}
    </SettingsSection>
  );
}
