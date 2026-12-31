export function Controls({ controls }: { controls: [string, string][] }) {
  return (
    <section className="max-w-xl">
      <h2 className="pb-3 text-2xl font-semibold">Controls</h2>
      <dl className="grid grid-cols-2 gap-x-4 gap-y-3">
        {controls.map(([does, keys]) => (
          <div key={does} className="col-span-2 grid grid-cols-subgrid">
            <dt>{does}</dt>
            <dd className="text-fg-muted">{keys}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
