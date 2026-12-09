// One product a new key may use. A brighter fill shows it is on.
export function ProductToggle({
  name,
  label,
  help,
  defaultChecked,
}: {
  name: string;
  label: string;
  help: string;
  defaultChecked: boolean;
}) {
  return (
    <label className="rounded-control bg-raised/40 hover:bg-raised/70 has-checked:bg-accent/15 flex cursor-pointer items-start gap-2.5 px-3 py-2.5 transition-colors">
      <input
        type="checkbox"
        name="products"
        value={name}
        defaultChecked={defaultChecked}
        className="accent-accent mt-0.5 size-4 shrink-0"
      />
      <span className="flex min-w-0 flex-col">
        <span className="text-sm font-medium">{label}</span>
        <span className="text-fg-muted text-caption">{help}</span>
      </span>
    </label>
  );
}
