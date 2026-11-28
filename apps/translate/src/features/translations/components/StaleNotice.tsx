import { useApplyEdits } from "~/features/translations/components/use-apply-edits";
import { Button } from "~/ui/Button";

export function StaleNotice({
  slug,
  keyName,
  locale,
  since,
}: {
  slug: string;
  keyName: string;
  locale: string;
  since: string[];
}) {
  const apply = useApplyEdits();
  const changed = since.map((code) => code.toUpperCase()).join(", ");
  return (
    <div className="text-caption border-warn/40 bg-warn/8 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border px-3 py-2">
      <p className="text-fg-muted min-w-0 flex-1">
        <span className="text-warn font-medium">May be out of sync.</span>{" "}
        {changed} changed after this text. Check that it still says the same.
      </p>
      <Button
        size="sm"
        variant="ghost"
        loading={apply.isPending}
        onClick={() =>
          apply.mutate({
            project: slug,
            message: `Checked ${locale.toUpperCase()} against ${changed}: still matches`,
            edits: [{ type: "confirm", key: keyName, locale }],
          })
        }
      >
        Still matches
      </Button>
    </div>
  );
}
