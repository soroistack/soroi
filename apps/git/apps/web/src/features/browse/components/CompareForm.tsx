import type { RepoHeader } from "~/features/browse/browse";
import { useNavigate } from "@tanstack/react-router";
import { RefInput } from "~/features/browse/components/RefInput";
import { compareUrl } from "~/features/browse/urls";
import { Button } from "~/ui/Button";
import { formText } from "~/ui/form-text";
import { Icon } from "~/ui/Icon";
import { Select } from "~/ui/Select";

interface Props {
  repo: RepoHeader;
  base: string;
  head: string;
  mode: "..." | "..";
}

export function CompareForm({ repo, base, head, mode }: Props) {
  const navigate = useNavigate();
  function go(form: HTMLFormElement | null, swap = false) {
    if (!form) return;
    const f = new FormData(form);
    const b = formText(f, "base").trim();
    const h = formText(f, "head").trim();
    const m = formText(f, "mode") === ".." ? ".." : "...";
    if (b && h)
      void navigate({
        href: swap ? compareUrl(repo, h, b, m) : compareUrl(repo, b, h, m),
      });
  }
  return (
    <form
      key={`${base}${mode}${head}`}
      className="flex flex-wrap items-end gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        go(e.currentTarget);
      }}
    >
      <RefInput repo={repo} name="base" label="Base" defaultValue={base} />
      <Button
        type="button"
        variant="ghost"
        size="sm"
        aria-label="Swap base and head"
        className="mb-1"
        onClick={(e) => go(e.currentTarget.form, true)}
      >
        <Icon name="arrow" className="size-4" />
      </Button>
      <RefInput repo={repo} name="head" label="Compare" defaultValue={head} />
      <label className="flex flex-col gap-1.5">
        <span className="text-caption text-fg-muted">Show</span>
        <Select name="mode" defaultValue={mode}>
          <option value="...">Changes since they split</option>
          <option value="..">Direct difference</option>
        </Select>
      </label>
      <Button variant="primary">Compare</Button>
    </form>
  );
}
