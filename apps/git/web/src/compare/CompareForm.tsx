import { navigate } from "../app/router";
import type { RepoContext } from "../app/types";
import { Button } from "../ui/Button";
import { Icon } from "../ui/Icon";
import { Select } from "../ui/Select";
import { compareUrl } from "../browse/urls";
import { RefInput } from "./RefInput";

type Props = { repo: RepoContext; base: string; head: string; mode: "..." | ".." };

export function CompareForm({ repo, base, head, mode }: Props) {
  function go(form: HTMLFormElement, swap = false) {
    const f = new FormData(form);
    const b = String(f.get("base")).trim();
    const h = String(f.get("head")).trim();
    const m = f.get("mode") === ".." ? ".." : "...";
    if (b && h) navigate(swap ? compareUrl(repo, h, b, m) : compareUrl(repo, b, h, m));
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
      <Button type="button" variant="ghost" size="sm" aria-label="Swap base and head" className="mb-1" onClick={(e) => go(e.currentTarget.form!, true)}>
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
