// Another person's pointer on the board, drawn at screen size like in Figma. left and top are CSS lengths.
export function RemoteCursorMark({
  name,
  hue,
  left,
  top,
}: {
  name: string;
  hue: number;
  left: string;
  top: string;
}) {
  const color = `oklch(0.62 0.17 ${hue})`;
  return (
    <div
      className="pointer-events-none absolute top-0 left-0 transition-transform duration-(--cursor-glide,100ms) ease-out"
      style={{ transform: `translate(${left}, ${top})` }}
    >
      <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden>
        <path
          d="M2 1.5 15.5 8.2 9.2 9.6 6.4 15.6Z"
          fill={color}
          stroke="white"
          strokeWidth="1.4"
          strokeLinejoin="round"
        />
      </svg>
      <span
        className="text-2xs absolute top-4 left-3.5 rounded-md px-1.5 py-0.5 font-medium whitespace-nowrap text-white"
        style={{ backgroundColor: color }}
      >
        {name}
      </span>
    </div>
  );
}
