import type { Game } from "~/features/games/games";

export function Controls({ controls }: { controls: Game["controls"] }) {
  const pads = controls.some(([, , pad]) => pad);
  return (
    <table className="w-full max-w-xl text-left">
      <thead className="text-fg-subtle text-sm">
        <tr>
          <th className="text-fg pb-2 text-2xl font-semibold">Controls</th>
          <th className="pb-2 font-normal">Keyboard</th>
          {pads ? <th className="pb-2 font-normal">Controller</th> : null}
        </tr>
      </thead>
      <tbody>
        {controls.map(([does, keys, pad]) => (
          <tr key={does}>
            <td className="py-1.5 pr-4">{does}</td>
            <td className="text-fg-muted py-1.5 pr-4">{keys}</td>
            {pads ? <td className="text-fg-muted py-1.5">{pad}</td> : null}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
