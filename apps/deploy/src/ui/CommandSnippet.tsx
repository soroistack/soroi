import { useT } from "~/features/i18n/use-t";
import { CopyButton } from "~/ui/CopyButton";

export function CommandSnippet({
  label,
  code,
}: {
  label: string;
  code: string;
}) {
  const t = useT();
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-fg-muted text-[0.8125rem]">{label}</span>
      <div className="border-line bg-raised/40 rounded-control relative border">
        <pre className="text-fg px-3 py-2.5 pr-11 font-mono text-[0.8125rem] leading-relaxed wrap-anywhere whitespace-pre-wrap">
          {code}
        </pre>
        <CopyButton
          value={code}
          label={t("ui.commandSnippet.label", { label })}
          className="absolute top-2 right-2"
        />
      </div>
    </div>
  );
}
