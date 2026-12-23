export function LoafCard({
  name,
  note,
  price,
  left,
}: {
  name: string;
  note: string;
  price: string;
  left?: number;
}) {
  return (
    <article className="bg-crust-100 flex flex-col gap-3 rounded-2xl p-5">
      <div className="bg-crust-200 aspect-[4/3] rounded-xl" />
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="font-display text-xl">{name}</h3>
        <span className="text-sm font-semibold tabular-nums">{price}</span>
      </div>
      <p className="text-crust-700 text-sm">{note}</p>
      {left !== undefined ? (
        <p className="text-xs font-medium">
          {left === 0 ? "Sold out today" : `${left} left for tomorrow`}
        </p>
      ) : null}
    </article>
  );
}
