const times = ["8:00", "9:15", "10:30", "11:45", "14:00", "15:15"];
const taken = ["8:00", "14:00"];

export function Times({
  picked,
  onPick,
  small = false,
}: {
  picked: string | null;
  onPick: (time: string) => void;
  small?: boolean;
}) {
  if (small)
    return (
      <p className="h-34 text-xs leading-5 text-(--leaf)/60">
        Free times: 9:15, 10:30, 11:45, 15:15. Pick one from the list and send
        us an e-mail.
      </p>
    );
  return (
    <div className="grid grid-cols-3 gap-2">
      {times.map((time) => (
        <button
          key={time}
          type="button"
          disabled={taken.includes(time)}
          aria-pressed={time === picked}
          onClick={() => onPick(time)}
          className={`h-16 rounded-(--corner) text-2xl font-semibold tabular-nums transition-colors duration-150 disabled:line-through disabled:opacity-35 ${time === picked ? "bg-(--leaf) text-(--cream)" : "bg-(--pale) enabled:hover:bg-(--juice)"}`}
        >
          {time}
        </button>
      ))}
    </div>
  );
}
